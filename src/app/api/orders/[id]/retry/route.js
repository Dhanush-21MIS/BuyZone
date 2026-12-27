import { NextResponse } from "next/server";
import { LogCategory, LogSeverity, OrderStatus, PaymentStatus, } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { logEvent } from "@/lib/logger";
import { createSimulatorOrder, getRazorpayClient, isRazorpayConfigured, isSimulatorEnabled, } from "@/lib/razorpay";
import { generateRequestId } from "@/lib/security";
/**
 * Safely creates a fresh payment attempt on an existing FAILED order.
 * Blocks retry if any previous attempt already deducted money or was captured.
 */
export async function POST(_req, context) {
    const requestId = generateRequestId();
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const order = await prisma.order.findUnique({
        where: { id },
        include: { payments: { orderBy: { createdAt: "desc" } } },
    });
    if (!order || order.userId !== session.userId) {
        return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (order.status === OrderStatus.PAID) {
        return NextResponse.json({ error: "This order is already paid." }, { status: 400 });
    }
    const hasDeductedAttempt = order.payments.some((p) => p.amountDeducted ||
        p.status === PaymentStatus.CAPTURED ||
        p.status === PaymentStatus.AMOUNT_DEDUCTED_UNCONFIRMED);
    if (hasDeductedAttempt) {
        await logEvent({
            requestId,
            severity: LogSeverity.WARN,
            category: LogCategory.SECURITY,
            message: "Blocked duplicate retry on order with deducted payment attempt",
            userId: session.userId,
            userEmail: session.email,
            orderId: order.id,
            path: `/api/orders/${id}/retry`,
            method: "POST",
            statusCode: 409,
        });
        return NextResponse.json({
            error: "A previous payment attempt may have deducted money. Please use 'Verify Status Now' instead of retrying.",
        }, { status: 409 });
    }
    try {
        let gatewayMode = "SIMULATOR";
        let gatewayOrderId;
        if (isRazorpayConfigured()) {
            const razorpay = getRazorpayClient();
            const rpOrder = await razorpay.orders.create({
                amount: order.totalPaise,
                currency: "INR",
                receipt: `${order.orderNumber}-R${order.payments.length + 1}`,
                notes: { orderId: order.id, retry: "true" },
            });
            gatewayMode = "RAZORPAY";
            gatewayOrderId = rpOrder.id;
        }
        else if (isSimulatorEnabled()) {
            const simOrder = createSimulatorOrder(order.totalPaise, `${order.orderNumber}-R${order.payments.length + 1}`);
            gatewayMode = "SIMULATOR";
            gatewayOrderId = simOrder.id;
        }
        else {
            throw new Error("Payment gateway is not configured.");
        }
        const payment = await prisma.$transaction(async (tx) => {
            await tx.order.update({
                where: { id: order.id },
                data: { status: OrderStatus.PENDING_PAYMENT },
            });
            return tx.payment.create({
                data: {
                    orderId: order.id,
                    gateway: gatewayMode,
                    gatewayOrderId,
                    status: PaymentStatus.PENDING,
                    amountPaise: order.totalPaise,
                    currency: "INR",
                    metadata: { retry: true, requestId },
                },
            });
        });
        await logEvent({
            requestId,
            severity: LogSeverity.INFO,
            category: LogCategory.PAYMENT,
            message: `Retry payment initialized for order ${order.orderNumber}`,
            userId: session.userId,
            userEmail: session.email,
            orderId: order.id,
            paymentId: payment.id,
            path: `/api/orders/${id}/retry`,
            method: "POST",
            statusCode: 201,
        });
        return NextResponse.json({
            order: {
                id: order.id,
                orderNumber: order.orderNumber,
                totalPaise: order.totalPaise,
            },
            payment,
            gatewayMode,
            razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || null,
        });
    }
    catch (err) {
        await logEvent({
            requestId,
            severity: LogSeverity.ERROR,
            category: LogCategory.PAYMENT_FAILURE,
            message: "Failed to create retry payment attempt",
            userId: session.userId,
            userEmail: session.email,
            orderId: order.id,
            stack: err instanceof Error ? err.stack : null,
        });
        return NextResponse.json({ error: "Unable to retry payment right now." }, { status: 500 });
    }
}
