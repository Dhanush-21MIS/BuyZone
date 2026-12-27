import { NextResponse } from "next/server";
import { LogCategory, LogSeverity, OrderStatus, PaymentStatus, } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logEvent } from "@/lib/logger";
import { generateRequestId, verifyRazorpayWebhookSignature, } from "@/lib/security";
export async function POST(req) {
    const requestId = generateRequestId();
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "";
    let signatureValid = false;
    if (webhookSecret && signature) {
        signatureValid = verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret);
    }
    let parsedBody = {};
    try {
        parsedBody = JSON.parse(rawBody);
    }
    catch {
        return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
    const eventType = String(parsedBody.event || "unknown");
    const eventId = req.headers.get("x-razorpay-event-id") ||
        `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    // Idempotent webhook check
    const existingEvent = await prisma.webhookEvent.findUnique({
        where: { eventId },
    });
    if (existingEvent) {
        return NextResponse.json({ status: "duplicate_ignored" });
    }
    if (webhookSecret && !signatureValid) {
        await prisma.webhookEvent.create({
            data: {
                eventId,
                eventType,
                gateway: "RAZORPAY",
                payload: parsedBody,
                signatureValid: false,
                processed: false,
                processingNote: "Rejected: invalid webhook signature",
            },
        });
        await logEvent({
            requestId,
            severity: LogSeverity.CRITICAL,
            category: LogCategory.SECURITY,
            message: "Rejected Razorpay webhook with invalid HMAC signature",
            path: "/api/payments/webhook",
            method: "POST",
            statusCode: 401,
            metadata: { eventId, eventType },
        });
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
    try {
        const payloadObj = parsedBody.payload;
        const entity = payloadObj?.payment?.entity;
        const gatewayOrderId = entity?.order_id ? String(entity.order_id) : null;
        const gatewayPaymentId = entity?.id ? String(entity.id) : null;
        const errorCode = entity?.error_code ? String(entity.error_code) : null;
        const errorDesc = entity?.error_description
            ? String(entity.error_description)
            : null;
        let processingNote = "Logged event";
        if (gatewayOrderId) {
            const payment = await prisma.payment.findUnique({
                where: { gatewayOrderId },
            });
            if (payment) {
                if (eventType === "payment.captured") {
                    const wasUnconfirmed = payment.status === PaymentStatus.AMOUNT_DEDUCTED_UNCONFIRMED ||
                        payment.status === PaymentStatus.PENDING ||
                        payment.status === PaymentStatus.FAILED;
                    await prisma.$transaction([
                        prisma.payment.update({
                            where: { id: payment.id },
                            data: {
                                gatewayPaymentId: gatewayPaymentId || payment.gatewayPaymentId,
                                status: PaymentStatus.CAPTURED,
                                amountDeducted: true,
                                webhookVerified: true,
                                lastCheckedAt: new Date(),
                            },
                        }),
                        prisma.order.update({
                            where: { id: payment.orderId },
                            data: { status: OrderStatus.PAID },
                        }),
                    ]);
                    if (wasUnconfirmed) {
                        await prisma.reconciliationEvent.create({
                            data: {
                                orderId: payment.orderId,
                                paymentId: payment.id,
                                scenario: "WEBHOOK_AUTO_RECOVERY",
                                previousStatus: payment.status,
                                newStatus: PaymentStatus.CAPTURED,
                                actionTaken: "AUTO_RECOVERED_TO_PAID",
                                resolved: true,
                                resolvedBy: "RAZORPAY_WEBHOOK",
                                note: "Order recovered automatically via signed webhook.",
                            },
                        });
                    }
                    processingNote = "Payment marked CAPTURED & order PAID";
                }
                else if (eventType === "payment.failed") {
                    await prisma.payment.update({
                        where: { id: payment.id },
                        data: {
                            gatewayPaymentId: gatewayPaymentId || payment.gatewayPaymentId,
                            status: PaymentStatus.FAILED,
                            errorCode,
                            errorDescription: errorDesc,
                            webhookVerified: true,
                            lastCheckedAt: new Date(),
                        },
                    });
                    await prisma.order.update({
                        where: { id: payment.orderId },
                        data: { status: OrderStatus.FAILED },
                    });
                    processingNote = "Payment marked FAILED";
                }
            }
        }
        await prisma.webhookEvent.create({
            data: {
                eventId,
                eventType,
                gateway: "RAZORPAY",
                payload: parsedBody,
                signatureValid,
                processed: true,
                processingNote,
            },
        });
        await logEvent({
            requestId,
            severity: eventType === "payment.failed" ? LogSeverity.WARN : LogSeverity.INFO,
            category: LogCategory.WEBHOOK,
            message: `Webhook processed: ${eventType} (${processingNote})`,
            path: "/api/payments/webhook",
            method: "POST",
            statusCode: 200,
            metadata: { eventId, eventType, gatewayOrderId, gatewayPaymentId },
        });
        return NextResponse.json({ ok: true, processingNote });
    }
    catch (err) {
        await logEvent({
            requestId,
            severity: LogSeverity.ERROR,
            category: LogCategory.WEBHOOK,
            message: "Webhook processing error",
            path: "/api/payments/webhook",
            method: "POST",
            statusCode: 500,
            stack: err instanceof Error ? err.stack : null,
        });
        return NextResponse.json({ error: "Webhook error" }, { status: 500 });
    }
}
