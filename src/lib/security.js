import crypto from "crypto";
const SENSITIVE_KEYS = new Set([
    "password",
    "passwordhash",
    "secret",
    "token",
    "authorization",
    "cookie",
    "card",
    "cardnumber",
    "cvv",
    "pin",
    "upipin",
    "otp",
    "apikey",
    "keysecret",
    "webhooksecret",
]);
export function generateRequestId() {
    return `req_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}
export function generateOrderNumber() {
    const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, "");
    const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `MK-${datePart}-${rand}`;
}
export function timingSafeEqualHex(a, b) {
    try {
        const bufA = Buffer.from(a, "utf8");
        const bufB = Buffer.from(b, "utf8");
        if (bufA.length !== bufB.length)
            return false;
        return crypto.timingSafeEqual(bufA, bufB);
    }
    catch {
        return false;
    }
}
export function hmacSha256(payload, secret) {
    return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}
export function verifyRazorpayPaymentSignature(razorpayOrderId, razorpayPaymentId, signature, secret) {
    const expected = hmacSha256(`${razorpayOrderId}|${razorpayPaymentId}`, secret);
    return timingSafeEqualHex(expected, signature);
}
export function verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret) {
    const expected = hmacSha256(rawBody, webhookSecret);
    return timingSafeEqualHex(expected, signature);
}
/**
 * Recursively masks sensitive keys so secrets, card numbers, PINs,
 * and tokens are never written to log files or the database.
 */
export function sanitizeMetadata(value, depth = 0) {
    if (depth > 5)
        return "[TRUNCATED]";
    if (value === null || value === undefined)
        return value;
    if (typeof value === "string") {
        return value.length > 1000 ? `${value.slice(0, 1000)}...[truncated]` : value;
    }
    if (typeof value !== "object")
        return value;
    if (Array.isArray(value)) {
        return value.slice(0, 30).map((item) => sanitizeMetadata(item, depth + 1));
    }
    const output = {};
    for (const [k, v] of Object.entries(value)) {
        if (SENSITIVE_KEYS.has(k.toLowerCase().replace(/[^a-z]/g, ""))) {
            output[k] = "[REDACTED]";
        }
        else {
            output[k] = sanitizeMetadata(v, depth + 1);
        }
    }
    return output;
}
// Simple in-memory rate limiter for dev / single-instance protection
const rateStore = new Map();
export function checkRateLimit(key, maxRequests = 30, windowMs = 60_000) {
    const now = Date.now();
    const entry = rateStore.get(key);
    if (!entry || now > entry.resetAt) {
        rateStore.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, remaining: maxRequests - 1 };
    }
    if (entry.count >= maxRequests) {
        return { allowed: false, remaining: 0 };
    }
    entry.count += 1;
    return { allowed: true, remaining: maxRequests - entry.count };
}
