import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { LogCategory, LogSeverity, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { setSessionCookie } from "@/lib/auth";
import { logEvent } from "@/lib/logger";
import { checkRateLimit, generateRequestId } from "@/lib/security";
const registerSchema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(120),
    password: z.string().min(6).max(100),
});
export async function POST(req) {
    const requestId = generateRequestId();
    const ip = req.headers.get("x-forwarded-for") || "local";
    if (!checkRateLimit(`register:${ip}`, 15, 60_000).allowed) {
        return NextResponse.json({ error: "Too many registration attempts. Please try again shortly." }, { status: 429 });
    }
    try {
        const body = await req.json();
        const parsed = registerSchema.safeParse(body);
        if (!parsed.success) {
            await logEvent({
                requestId,
                severity: LogSeverity.WARN,
                category: LogCategory.USER_ERROR,
                message: "Registration validation failed",
                path: "/api/auth/register",
                method: "POST",
                statusCode: 400,
                metadata: { issues: parsed.error.issues.map((i) => i.message) },
            });
            return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
        }
        const email = parsed.data.email.toLowerCase();
        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing) {
            return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
        }
        const passwordHash = await bcrypt.hash(parsed.data.password, 12);
        const user = await prisma.user.create({
            data: {
                name: parsed.data.name,
                email,
                passwordHash,
                role: Role.CUSTOMER,
            },
            select: { id: true, name: true, email: true, role: true },
        });
        await setSessionCookie(user);
        await logEvent({
            requestId,
            severity: LogSeverity.INFO,
            category: LogCategory.AUTH,
            message: "New user registered",
            userId: user.id,
            userEmail: user.email,
            path: "/api/auth/register",
            method: "POST",
            statusCode: 201,
        });
        return NextResponse.json({ user }, { status: 201 });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        await logEvent({
            requestId,
            severity: LogSeverity.ERROR,
            category: LogCategory.API_BUG,
            message: `Registration error: ${message}`,
            path: "/api/auth/register",
            method: "POST",
            statusCode: 500,
            stack: err instanceof Error ? err.stack : null,
        });
        return NextResponse.json({ error: "Unable to create account right now.", requestId }, { status: 500 });
    }
}
