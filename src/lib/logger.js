import fs from "fs";
import path from "path";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateRequestId, sanitizeMetadata } from "@/lib/security";
const BUCKET_MAP = {
    SYSTEM: "system",
    AUTH: "system",
    SECURITY: "system",
    USER_ERROR: "errors",
    API_BUG: "errors",
    APP_CRASH: "crashes",
    PAYMENT: "payments",
    PAYMENT_FAILURE: "payments",
    WEBHOOK: "payments",
    RECONCILIATION: "reconciliation",
};
function isFileLoggingDisabled() {
    return process.env.DISABLE_FILE_LOGS === "true" || typeof process.cwd !== "function";
}
function getLogDir() {
    const dir = process.env.LOG_DIR || "./logs";
    return path.resolve(process.cwd(), dir);
}
function getMaxFileBytes() {
    const mb = Number(process.env.LOG_MAX_FILE_MB || 5);
    return Math.max(1, mb) * 1024 * 1024;
}
function ensureLogDir() {
    const dir = getLogDir();
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
}
function getDailyLogFilePath(category) {
    const dir = ensureLogDir();
    const bucket = BUCKET_MAP[category] || "system";
    const dateStr = new Date().toISOString().slice(0, 10);
    let fileName = `${bucket}-${dateStr}.log`;
    let absolutePath = path.join(dir, fileName);
    // Rotate if file exceeds max size
    try {
        const maxBytes = getMaxFileBytes();
        if (fs.existsSync(absolutePath) && fs.statSync(absolutePath).size >= maxBytes) {
            let part = 1;
            while (part < 100) {
                fileName = `${bucket}-${dateStr}.part${part}.log`;
                absolutePath = path.join(dir, fileName);
                if (!fs.existsSync(absolutePath) || fs.statSync(absolutePath).size < maxBytes) {
                    break;
                }
                part += 1;
            }
        }
    }
    catch {
        // fallback to base file name
    }
    return {
        absolutePath,
        relativePath: `logs/${fileName}`,
    };
}
/**
 * Removes log files older than LOG_RETENTION_DAYS (default 30 days).
 */
export function cleanupOldLogFiles() {
    if (isFileLoggingDisabled())
        return 0;
    let deleted = 0;
    try {
        const dir = getLogDir();
        if (!fs.existsSync(dir))
            return 0;
        const retentionDays = Number(process.env.LOG_RETENTION_DAYS || 30);
        const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
        for (const file of fs.readdirSync(dir)) {
            if (!file.endsWith(".log"))
                continue;
            const fullPath = path.join(dir, file);
            const stat = fs.statSync(fullPath);
            if (stat.mtimeMs < cutoffMs) {
                fs.unlinkSync(fullPath);
                deleted += 1;
            }
        }
    }
    catch {
        // non-fatal
    }
    return deleted;
}
export function listLogFiles() {
    if (isFileLoggingDisabled())
        return [];
    try {
        const dir = ensureLogDir();
        const files = fs
            .readdirSync(dir)
            .filter((f) => f.endsWith(".log"))
            .map((fileName) => {
            const fullPath = path.join(dir, fileName);
            const stat = fs.statSync(fullPath);
            const content = fs.readFileSync(fullPath, "utf8");
            const lineCount = content
                ? content.split("\n").filter((l) => l.trim().length > 0).length
                : 0;
            const bucket = fileName.split("-")[0] || "system";
            return {
                fileName,
                sizeBytes: stat.size,
                updatedAt: stat.mtime.toISOString(),
                lineCount,
                bucket,
            };
        })
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        return files;
    }
    catch {
        return [];
    }
}
export function readSafeLogFile(fileName) {
    if (isFileLoggingDisabled())
        return null;
    // Prevent directory traversal
    const baseName = path.basename(fileName);
    if (!baseName.endsWith(".log") || baseName !== fileName)
        return null;
    const fullPath = path.join(ensureLogDir(), baseName);
    if (!fs.existsSync(fullPath))
        return null;
    return fs.readFileSync(fullPath, "utf8");
}
/**
 * Dual logger:
 * 1) Appends sanitized JSONL line to rotating daily file under /logs
 * 2) Persists structured record in PostgreSQL SystemLog table
 */
export async function logEvent(input) {
    const requestId = input.requestId || generateRequestId();
    const safeMetadata = input.metadata
        ? sanitizeMetadata(input.metadata)
        : undefined;
    const safeStack = input.stack ? input.stack.slice(0, 4000) : undefined;
    const timestamp = new Date().toISOString();
    const fileLogsOff = isFileLoggingDisabled();
    let absolutePath = null;
    let relativePath = "cloudflare-workers";
    if (!fileLogsOff) {
        try {
            const paths = getDailyLogFilePath(input.category);
            absolutePath = paths.absolutePath;
            relativePath = paths.relativePath;
        }
        catch {
            relativePath = "db-only";
        }
    }
    const jsonlRecord = {
        timestamp,
        requestId,
        severity: input.severity,
        category: input.category,
        message: input.message,
        userId: input.userId || undefined,
        userEmail: input.userEmail || undefined,
        orderId: input.orderId || undefined,
        paymentId: input.paymentId || undefined,
        path: input.path || undefined,
        method: input.method || undefined,
        statusCode: input.statusCode || undefined,
        errorCode: input.errorCode || undefined,
        stack: safeStack,
        metadata: safeMetadata,
    };
    if (fileLogsOff) {
        console.log(JSON.stringify(jsonlRecord));
    }
    else if (absolutePath) {
        try {
            fs.appendFileSync(absolutePath, `${JSON.stringify(jsonlRecord)}\n`, "utf8");
        }
        catch (fileErr) {
            console.error("[BuyZone Logger] Failed writing log file:", fileErr);
        }
    }
    try {
        await prisma.systemLog.create({
            data: {
                requestId,
                severity: input.severity,
                category: input.category,
                message: input.message,
                userId: input.userId ?? null,
                userEmail: input.userEmail ?? null,
                orderId: input.orderId ?? null,
                paymentId: input.paymentId ?? null,
                path: input.path ?? null,
                method: input.method ?? null,
                statusCode: input.statusCode ?? null,
                errorCode: input.errorCode ?? null,
                stack: safeStack ?? null,
                metadata: safeMetadata
                    ? safeMetadata
                    : Prisma.JsonNull,
                filePath: relativePath,
            },
        });
    }
    catch (dbErr) {
        console.error("[MyKart Logger] Failed writing DB log:", dbErr);
    }
    return requestId;
}
