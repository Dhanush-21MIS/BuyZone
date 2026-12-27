import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { logEvent } from "@/lib/logger";
import { checkRateLimit, generateRequestId } from "@/lib/security";
const clientLogSchema = z.object({
    severity: z.enum(["INFO", "WARN", "ERROR", "CRITICAL"]).default("ERROR"),
    category: z
        .enum(["USER_ERROR", "APP_CRASH", "PAYMENT_FAILURE", "API_BUG"])
        .default("APP_CRASH"),
    message: z.string().trim().min(1).max(500),
    path: z.string().max(250).optional(),
    orderId: z.string().max(100).optional(),
    errorCode: z.string().max(100).optional(),
    stack: z.string().max(3000).optional(),
    metadata: z.record(z.unknown()).optional(),
});
export async function POST(req) {
    const requestId = generateRequestId();
    const ip = req.headers.get("x-forwarded-for") || "local";
    if (!checkRateLimit(`clientlog:${ip}`, 40, 60_000).allowed) {
        return NextResponse.json({ error: "Rate limited" }, { status: 429 });
    }
    try {
        const body = await req.json();
        const parsed = clientLogSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: "Invalid log payload" }, { status: 400 });
        }
        const session = await getSession();
        await logEvent({
            requestId,
            severity: parsed.data.severity,
            category: parsed.data.category,
            message: parsed.data.message,
            userId: session?.userId || null,
            userEmail: session?.email || null,
            orderId: parsed.data.orderId || null,
            path: parsed.data.path || null,
            method: "CLIENT",
            errorCode: parsed.data.errorCode || null,
            stack: parsed.data.stack || null,
            metadata: {
                ...(parsed.data.metadata || {}),
                userAgent: req.headers.get("user-agent")?.slice(0, 180) || "unknown",
            },
        });
        return NextResponse.json({ ok: true, requestId });
    }
    catch {
        return NextResponse.json({ error: "Failed to record log" }, { status: 500 });
    }
}
