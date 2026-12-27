import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { LogCategory, LogSeverity, OrderStatus, PaymentStatus, } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { logEvent } from "@/lib/logger";
import { createSimulatorSignature, getSimulatorSecret, isRazorpayConfigured, } from "@/lib/razorpay";
import { generateRequestId, verifyRazorpayPaymentSignature, } from "@/lib/security";
const verifySchema = z.object({
    orderId: z.string().min(1),
    gatewayOrderId: z.string().min(1),
    gatewayPaymentId: z.string().optional(),
    gatewaySignature: z.string().optional(),
    method: z.string().optional(),
    // Dev/Test simulator scenario controls
    simulatorScenario: z
        .enum([
        "SUCCESS",
        "BANK_DECLINED",
        "NETWORK_DROP",
        "AMOUNT_DEDUCTED_CALLBACK_FAILED",
        "USER_CANCELLED",
    ])
        .optional(),
});
export async function POST(req) {
    const requestId = generateRequestId();
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    try {
        const body = await req.json();
        const parsed = verifySchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: "Invalid verification payload." }, { status: 400 });
        }
        const order = await prisma.order.findUnique({
            where: { id: parsed.data.orderId },
            include: { items: true, payments: { orderBy: { createdAt: "desc" } } },
        });
        if (!order || order.userId !== session.userId) {
            return NextResponse.json({ error: "Order not found." }, { status: 404 });
        }
        const payment = order.payments.find((p) => p.gatewayOrderId === parsed.data.gatewayOrderId);
        if (!payment) {
            await logEvent({
                requestId,
                severity: LogSeverity.CRITICAL,
                category: LogCategory.SECURITY,
                message: "Payment verification mismatch: gatewayOrderId not found on order",
                userId: session.userId,
                userEmail: session.email,
                orderId: order.id,
                path: "/api/payments/verify",
                method: "POST",
                statusCode: 400,
                metadata: { gatewayOrderId: parsed.data.gatewayOrderId },
            });
            return NextResponse.json({ error: "Payment record mismatch detected." }, { status: 400 });
        }
        // Handle Built-in Simulator Scenarios
        if (payment.gateway === "SIMULATOR") {
            const scenario = parsed.data.simulatorScenario || "SUCCESS";
            const simPaymentId = parsed.data.gatewayPaymentId ||
                `pay_sim_${crypto.randomBytes(6).toString("hex")}`;
            const method = parsed.data.method || "UPI";
            if (scenario === "USER_CANCELLED") {
                await prisma.payment.update({
                    where: { id: payment.id },
                    data: {
                        status: PaymentStatus.FAILED,
                        method,
                        errorCode: "CHECKOUT_DISMISSED",
                        errorDescription: "Customer closed payment window before completing payment.",
                    },
                });
                await prisma.order.update({
                    where: { id: order.id },
                    data: { status: OrderStatus.FAILED },
                });
                await logEvent({
                    requestId,
                    severity: LogSeverity.WARN,
                    category: LogCategory.USER_ERROR,
                    message: "Customer dismissed checkout modal before paying",
                    userId: session.userId,
                    userEmail: session.email,
                    orderId: order.id,
                    paymentId: payment.id,
                    errorCode: "CHECKOUT_DISMISSED",
                    path: "/api/payments/verify",
                    method: "POST",
                    statusCode: 400,
                });
                return NextResponse.json({
                    status: "FAILED",
                    errorCode: "CHECKOUT_DISMISSED",
                    message: "Payment was cancelled before completion. No money was deducted.",
                    requestId,
                }, { status: 400 });
            }
            if (scenario === "BANK_DECLINED") {
                await prisma.payment.update({
                    where: { id: payment.id },
                    data: {
                        gatewayPaymentId: simPaymentId,
                        status: PaymentStatus.FAILED,
                        method,
                        amountDeducted: false,
                        errorCode: "BAD_REQUEST_ERROR",
                        errorDescription: "Issuing bank declined the transaction (insufficient funds or limit exceeded).",
                    },
                });
                await prisma.order.update({
                    where: { id: order.id },
                    data: { status: OrderStatus.FAILED },
                });
                await logEvent({
                    requestId,
                    severity: LogSeverity.ERROR,
                    category: LogCategory.PAYMENT_FAILURE,
                    message: "Payment declined by issuing bank",
                    userId: session.userId,
                    userEmail: session.email,
                    orderId: order.id,
                    paymentId: payment.id,
                    errorCode: "BAD_REQUEST_ERROR",
                    path: "/api/payments/verify",
                    method: "POST",
                    statusCode: 402,
                    metadata: { method, gatewayPaymentId: simPaymentId },
                });
                return NextResponse.json({
                    status: "FAILED",
                    errorCode: "BAD_REQUEST_ERROR",
                    message: "Your bank declined the transaction. No amount was deducted.",
                    requestId,
                }, { status: 402 });
            }
            if (scenario === "NETWORK_DROP") {
                await prisma.payment.update({
                    where: { id: payment.id },
                    data: {
                        gatewayPaymentId: simPaymentId,
                        status: PaymentStatus.PENDING,
                        method,
                        amountDeducted: false,
                        errorCode: "GATEWAY_TIMEOUT",
                        errorDescription: "Network dropped while awaiting gateway confirmation.",
                    },
                });
                await logEvent({
                    requestId,
                    severity: LogSeverity.ERROR,
                    category: LogCategory.PAYMENT_FAILURE,
                    message: "Network timeout during payment confirmation",
                    userId: session.userId,
                    userEmail: session.email,
                    orderId: order.id,
                    paymentId: payment.id,
                    errorCode: "GATEWAY_TIMEOUT",
                    path: "/api/payments/verify",
                    method: "POST",
                    statusCode: 504,
                    metadata: { method, gatewayPaymentId: simPaymentId },
                });
                return NextResponse.json({
                    status: "PENDING",
                    errorCode: "GATEWAY_TIMEOUT",
                    message: "Connection dropped while verifying payment. Please use 'Check Payment Status' before retrying.",
                    requestId,
                }, { status: 504 });
            }
            if (scenario === "AMOUNT_DEDUCTED_CALLBACK_FAILED") {
                const bankRef = `UTR${Date.now()}`;
                await prisma.$transaction([
                    prisma.payment.update({
                        where: { id: payment.id },
                        data: {
                            gatewayPaymentId: simPaymentId,
                            status: PaymentStatus.AMOUNT_DEDUCTED_UNCONFIRMED,
                            method,
                            amountDeducted: true,
                            signatureVerified: false,
                            errorCode: "CALLBACK_LOST_AFTER_DEBIT",
                            errorDescription: "Bank/UPI debited the amount, but callback verification failed before order confirmation.",
                            metadata: { bankRef, simulated: true },
                        },
                    }),
                    prisma.reconciliationEvent.create({
                        data: {
                            orderId: order.id,
                            paymentId: payment.id,
                            scenario: "AMOUNT_DEDUCTED_CALLBACK_FAILED",
                            previousStatus: payment.status,
                            newStatus: PaymentStatus.AMOUNT_DEDUCTED_UNCONFIRMED,
                            actionTaken: "AUTO_FLAGGED_FOR_RECOVERY_OR_REFUND",
                            resolved: false,
                            note: `Bank debit confirmed (${bankRef}) but client callback failed.`,
                        },
                    }),
                ]);
                await logEvent({
                    requestId,
                    severity: LogSeverity.CRITICAL,
                    category: LogCategory.RECONCILIATION,
                    message: "CRITICAL: Amount deducted from customer account but payment confirmation failed",
                    userId: session.userId,
                    userEmail: session.email,
                    orderId: order.id,
                    paymentId: payment.id,
                    errorCode: "CALLBACK_LOST_AFTER_DEBIT",
                    path: "/api/payments/verify",
                    method: "POST",
                    statusCode: 409,
                    metadata: {
                        bankRef,
                        method,
                        gatewayPaymentId: simPaymentId,
                        amountPaise: payment.amountPaise,
                    },
                });
                return NextResponse.json({
                    status: "AMOUNT_DEDUCTED_UNCONFIRMED",
                    errorCode: "CALLBACK_LOST_AFTER_DEBIT",
                    bankRef,
                    message: "Amount was debited from your bank/UPI, but confirmation was interrupted. Your money is safe—click 'Verify Payment Status' or our system will auto-reconcile/refund it.",
                    requestId,
                }, { status: 409 });
            }
            // SUCCESS scenario: generate valid HMAC signature and verify it strictly
            const sig = createSimulatorSignature(payment.gatewayOrderId, simPaymentId);
            const isValid = verifyRazorpayPaymentSignature(payment.gatewayOrderId, simPaymentId, sig, getSimulatorSecret());
            if (!isValid) {
                throw new Error("Internal simulator signature verification failed");
            }
            await prisma.$transaction(async (tx) => {
                await tx.payment.update({
                    where: { id: payment.id },
                    data: {
                        gatewayPaymentId: simPaymentId,
                        gatewaySignature: sig,
                        status: PaymentStatus.CAPTURED,
                        method,
                        amountDeducted: true,
                        signatureVerified: true,
                        webhookVerified: true,
                        lastCheckedAt: new Date(),
                    },
                });
                await tx.order.update({
                    where: { id: order.id },
                    data: { status: OrderStatus.PAID },
                });
                // Clear user cart & decrement stock safely
                for (const item of order.items) {
                    await tx.product.update({
                        where: { id: item.productId },
                        data: { stock: { decrement: item.quantity } },
                    });
                }
                await tx.cartItem.deleteMany({ where: { userId: session.userId } });
            });
            await logEvent({
                requestId,
                severity: LogSeverity.INFO,
                category: LogCategory.PAYMENT,
                message: "Payment captured and cryptographically verified",
                userId: session.userId,
                userEmail: session.email,
                orderId: order.id,
                paymentId: payment.id,
                path: "/api/payments/verify",
                method: "POST",
                statusCode: 200,
                metadata: { gatewayPaymentId: simPaymentId, method, gateway: "SIMULATOR" },
            });
            return NextResponse.json({
                status: "CAPTURED",
                orderStatus: "PAID",
                paymentId: simPaymentId,
                orderNumber: order.orderNumber,
                requestId,
            });
        }
        // Real Razorpay Signature Verification
        if (!parsed.data.gatewayPaymentId ||
            !parsed.data.gatewaySignature ||
            !isRazorpayConfigured()) {
            return NextResponse.json({ error: "Missing Razorpay payment signature fields." }, { status: 400 });
        }
        const valid = verifyRazorpayPaymentSignature(parsed.data.gatewayOrderId, parsed.data.gatewayPaymentId, parsed.data.gatewaySignature, process.env.RAZORPAY_KEY_SECRET);
        if (!valid) {
            await prisma.payment.update({
                where: { id: payment.id },
                data: {
                    gatewayPaymentId: parsed.data.gatewayPaymentId,
                    status: PaymentStatus.FAILED,
                    signatureVerified: false,
                    errorCode: "INVALID_SIGNATURE",
                    errorDescription: "Razorpay HMAC signature mismatch detected.",
                },
            });
            await logEvent({
                requestId,
                severity: LogSeverity.CRITICAL,
                category: LogCategory.SECURITY,
                message: "Potential tampered payment: Razorpay signature verification failed",
                userId: session.userId,
                userEmail: session.email,
                orderId: order.id,
                paymentId: payment.id,
                errorCode: "INVALID_SIGNATURE",
                path: "/api/payments/verify",
                method: "POST",
                statusCode: 400,
            });
            return NextResponse.json({ error: "Payment signature verification failed.", requestId }, { status: 400 });
        }
        await prisma.$transaction(async (tx) => {
            await tx.payment.update({
                where: { id: payment.id },
                data: {
                    gatewayPaymentId: parsed.data.gatewayPaymentId,
                    gatewaySignature: parsed.data.gatewaySignature,
                    status: PaymentStatus.CAPTURED,
                    amountDeducted: true,
                    signatureVerified: true,
                    method: parsed.data.method || "RAZORPAY",
                    lastCheckedAt: new Date(),
                },
            });
            await tx.order.update({
                where: { id: order.id },
                data: { status: OrderStatus.PAID },
            });
            for (const item of order.items) {
                await tx.product.update({
                    where: { id: item.productId },
                    data: { stock: { decrement: item.quantity } },
                });
            }
            await tx.cartItem.deleteMany({ where: { userId: session.userId } });
        });
        await logEvent({
            requestId,
            severity: LogSeverity.INFO,
            category: LogCategory.PAYMENT,
            message: "Real Razorpay payment captured and verified",
            userId: session.userId,
            userEmail: session.email,
            orderId: order.id,
            paymentId: payment.id,
            path: "/api/payments/verify",
            method: "POST",
            statusCode: 200,
        });
        return NextResponse.json({
            status: "CAPTURED",
            orderStatus: "PAID",
            paymentId: parsed.data.gatewayPaymentId,
            orderNumber: order.orderNumber,
            requestId,
        });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        await logEvent({
            requestId,
            severity: LogSeverity.CRITICAL,
            category: LogCategory.API_BUG,
            message: `Payment verification crashed: ${message}`,
            userId: session.userId,
            userEmail: session.email,
            path: "/api/payments/verify",
            method: "POST",
            statusCode: 500,
            stack: err instanceof Error ? err.stack : null,
        });
        return NextResponse.json({ error: "Verification error. Your transaction is logged for recovery.", requestId }, { status: 500 });
    }
}
