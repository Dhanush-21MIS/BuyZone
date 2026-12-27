import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { LogCategory, LogSeverity } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { setSessionCookie } from "@/lib/auth";
import { logEvent } from "@/lib/logger";
import { checkRateLimit, generateRequestId } from "@/lib/security";
const loginSchema = z.object({
    email: z.string().trim().email(),
    password: z.string().min(1),
});
export async function POST(req) {
    const requestId = generateRequestId();
    const ip = req.headers.get("x-forwarded-for") || "local";
    if (!checkRateLimit(`login:${ip}`, 25, 60_000).allowed) {
        await logEvent({
            requestId,
            severity: LogSeverity.WARN,
            category: LogCategory.SECURITY,
            message: "Rate limit triggered on login endpoint",
            path: "/api/auth/login",
            method: "POST",
            statusCode: 429,
            metadata: { ip },
        });
        return NextResponse.json({ error: "Too many login attempts. Please wait a minute." }, { status: 429 });
    }
    try {
        const body = await req.json();
        const parsed = loginSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: "Please enter a valid email and password." }, { status: 400 });
        }
        const email = parsed.data.email.toLowerCase();
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
            await logEvent({
                requestId,
                severity: LogSeverity.WARN,
                category: LogCategory.AUTH,
                message: "Failed login attempt (unknown email)",
                userEmail: email,
                path: "/api/auth/login",
                method: "POST",
                statusCode: 401,
            });
            return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
        }
        const match = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!match) {
            await logEvent({
                requestId,
                severity: LogSeverity.WARN,
                category: LogCategory.SECURITY,
                message: "Failed login attempt (wrong password)",
                userId: user.id,
                userEmail: user.email,
                path: "/api/auth/login",
                method: "POST",
                statusCode: 401,
            });
            return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
        }
        await setSessionCookie(user);
        await logEvent({
            requestId,
            severity: LogSeverity.INFO,
            category: LogCategory.AUTH,
            message: "User logged in",
            userId: user.id,
            userEmail: user.email,
            path: "/api/auth/login",
            method: "POST",
            statusCode: 200,
        });
        return NextResponse.json({
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
            },
        });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        await logEvent({
            requestId,
            severity: LogSeverity.ERROR,
            category: LogCategory.API_BUG,
            message: `Login error: ${message}`,
            path: "/api/auth/login",
            method: "POST",
            statusCode: 500,
            stack: err instanceof Error ? err.stack : null,
        });
        return NextResponse.json({ error: "Unable to sign in right now.", requestId }, { status: 500 });
    }
}
