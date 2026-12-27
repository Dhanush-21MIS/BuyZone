import { NextResponse } from "next/server";
import { z } from "zod";
import { LogCategory, LogSeverity, OrderStatus, PaymentStatus, Role, } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { logEvent } from "@/lib/logger";
import { getRazorpayClient, isRazorpayConfigured } from "@/lib/razorpay";
import { generateRequestId } from "@/lib/security";
const checkSchema = z.object({
    orderId: z.string().min(1),
});
export async function POST(req) {
    const requestId = generateRequestId();
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json();
    const parsed = checkSchema.safeParse(body);
    if (!parsed.success) {
        return NextResponse.json({ error: "Invalid orderId" }, { status: 400 });
    }
    const order = await prisma.order.findUnique({
        where: { id: parsed.data.orderId },
        include: { payments: { orderBy: { createdAt: "desc" } } },
    });
    if (!order) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    if (order.userId !== session.userId && session.role !== Role.ADMIN) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const payment = order.payments[0];
    if (!payment) {
        return NextResponse.json({
            status: "NO_PAYMENT",
            message: "No payment attempt found for this order yet.",
        });
    }
    // Real Razorpay live status fetch
    if (payment.gateway === "RAZORPAY" && isRazorpayConfigured() && payment.gatewayOrderId) {
        try {
            const razorpay = getRazorpayClient();
            const rpPayments = await razorpay.orders.fetchPayments(payment.gatewayOrderId);
            const captured = rpPayments.items.find((p) => p.status === "captured");
            const authorized = rpPayments.items.find((p) => p.status === "authorized");
            if (captured) {
                await prisma.$transaction([
                    prisma.payment.update({
                        where: { id: payment.id },
                        data: {
                            gatewayPaymentId: captured.id,
                            status: PaymentStatus.CAPTURED,
                            amountDeducted: true,
                            signatureVerified: true,
                            lastCheckedAt: new Date(),
                        },
                    }),
                    prisma.order.update({
                        where: { id: order.id },
                        data: { status: OrderStatus.PAID },
                    }),
                ]);
                await logEvent({
                    requestId,
                    severity: LogSeverity.INFO,
                    category: LogCategory.RECONCILIATION,
                    message: "Live Razorpay status check auto-recovered order to PAID",
                    userId: session.userId,
                    userEmail: session.email,
                    orderId: order.id,
                    paymentId: payment.id,
                });
                return NextResponse.json({
                    status: "CAPTURED",
                    orderStatus: "PAID",
                    message: "Payment verified as CAPTURED with Razorpay. Your order is confirmed!",
                });
            }
            if (authorized) {
                await prisma.payment.update({
                    where: { id: payment.id },
                    data: {
                        gatewayPaymentId: authorized.id,
                        status: PaymentStatus.AMOUNT_DEDUCTED_UNCONFIRMED,
                        amountDeducted: true,
                        lastCheckedAt: new Date(),
                    },
                });
                return NextResponse.json({
                    status: "AMOUNT_DEDUCTED_UNCONFIRMED",
                    message: "Amount is authorized/deducted at the bank. Our team/auto-reconciler is finalizing capture or refund.",
                });
            }
        }
        catch (err) {
            await logEvent({
                requestId,
                severity: LogSeverity.ERROR,
                category: LogCategory.RECONCILIATION,
                message: "Razorpay live status check failed",
                orderId: order.id,
                paymentId: payment.id,
                stack: err instanceof Error ? err.stack : null,
            });
        }
    }
    // Simulator / Fallback response
    await prisma.payment.update({
        where: { id: payment.id },
        data: { lastCheckedAt: new Date() },
    });
    if (payment.status === PaymentStatus.AMOUNT_DEDUCTED_UNCONFIRMED) {
        await logEvent({
            requestId,
            severity: LogSeverity.WARN,
            category: LogCategory.RECONCILIATION,
            message: "User checked status on AMOUNT_DEDUCTED_UNCONFIRMED payment",
            userId: session.userId,
            userEmail: session.email,
            orderId: order.id,
            paymentId: payment.id,
        });
        return NextResponse.json({
            status: payment.status,
            amountDeducted: true,
            message: "Confirmed: Your bank/UPI debited the amount, and confirmation is pending reconciliation. You will either receive order confirmation or an automatic refund within 3–5 business days.",
        });
    }
    if (payment.status === PaymentStatus.CAPTURED) {
        return NextResponse.json({
            status: payment.status,
            orderStatus: "PAID",
            message: "Payment is already confirmed and your order is PAID.",
        });
    }
    if (payment.status === PaymentStatus.REFUNDED) {
        return NextResponse.json({
            status: payment.status,
            refundId: payment.refundId,
            message: `Your amount has been refunded (Ref: ${payment.refundId}).`,
        });
    }
    return NextResponse.json({
        status: payment.status,
        amountDeducted: payment.amountDeducted,
        message: payment.status === PaymentStatus.PENDING
            ? "Still awaiting confirmation from the bank. Please check again in a minute."
            : "No money was deducted for this failed attempt. You can safely retry payment.",
    });
}
