import Razorpay from "razorpay";
import crypto from "crypto";
import { hmacSha256 } from "@/lib/security";
export function isRazorpayConfigured() {
    return Boolean(process.env.RAZORPAY_KEY_ID &&
        process.env.RAZORPAY_KEY_SECRET &&
        process.env.RAZORPAY_KEY_ID.trim().length > 0 &&
        process.env.RAZORPAY_KEY_SECRET.trim().length > 0);
}
export function isSimulatorEnabled() {
    if (process.env.ENABLE_PAYMENT_SIMULATOR === "false")
        return false;
    return true;
}
export function getRazorpayClient() {
    if (!isRazorpayConfigured())
        return null;
    return new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
}
export function getSimulatorSecret() {
    return (process.env.RAZORPAY_WEBHOOK_SECRET ||
        process.env.AUTH_SECRET ||
        "mykart-simulator-secret");
}
export function createSimulatorOrder(amountPaise, receipt) {
    const id = `order_sim_${crypto.randomBytes(6).toString("hex")}`;
    return {
        id,
        amount: amountPaise,
        currency: "INR",
        receipt,
        status: "created",
    };
}
export function createSimulatorSignature(orderId, paymentId) {
    return hmacSha256(`${orderId}|${paymentId}`, getSimulatorSecret());
}
