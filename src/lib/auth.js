import crypto from "crypto";
import { cookies } from "next/headers";
import { hmacSha256, timingSafeEqualHex } from "@/lib/security";
export const SESSION_COOKIE_NAME = "mykart_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
function getAuthSecret() {
    return (process.env.AUTH_SECRET ||
        "mykart-local-dev-secret-change-me-before-production-2026");
}
export function createSessionToken(payload) {
    const fullPayload = {
        ...payload,
        exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
    };
    const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
    const sig = hmacSha256(encoded, getAuthSecret());
    return `${encoded}.${sig}`;
}
export function verifySessionToken(token) {
    try {
        const parts = token.split(".");
        if (parts.length !== 2)
            return null;
        const [encoded, sig] = parts;
        const expectedSig = hmacSha256(encoded, getAuthSecret());
        if (!timingSafeEqualHex(sig, expectedSig))
            return null;
        const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
        if (!payload.userId || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
            return null;
        }
        return payload;
    }
    catch {
        return null;
    }
}
export async function getSession() {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token)
        return null;
    return verifySessionToken(token);
}
export async function setSessionCookie(user) {
    const token = createSessionToken({
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
    });
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: SESSION_MAX_AGE_SECONDS,
    });
}
export async function clearSessionCookie() {
    const cookieStore = await cookies();
    cookieStore.delete(SESSION_COOKIE_NAME);
}
export function generateIdempotencyKey() {
    return `idem_${Date.now().toString(36)}_${crypto.randomBytes(8).toString("hex")}`;
}
