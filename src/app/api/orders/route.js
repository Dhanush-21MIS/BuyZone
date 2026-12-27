import { NextResponse } from "next/server";
import { z } from "zod";
import { LogCategory, LogSeverity, OrderStatus, PaymentStatus, } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession, generateIdempotencyKey } from "@/lib/auth";
import { calculateOrderTotals } from "@/lib/money";
import { logEvent } from "@/lib/logger";
import { createSimulatorOrder, getRazorpayClient, isRazorpayConfigured, isSimulatorEnabled, } from "@/lib/razorpay";
import { checkRateLimit, generateOrderNumber, generateRequestId, } from "@/lib/security";
const createOrderSchema = z.object({
    shippingName: z.string().trim().min(2).max(100),
    shippingPhone: z
        .string()
        .trim()
        .regex(/^[0-9+\-\s]{8,15}$/, "Enter a valid phone number"),
    shippingAddress: z.string().trim().min(5).max(250),
    shippingCity: z.string().trim().min(2).max(80),
    shippingPincode: z
        .string()
        .trim()
        .regex(/^[0-9]{5,8}$/, "Enter a valid pincode"),
    notes: z.string().trim().max(300).optional(),
    idempotencyKey: z.string().trim().min(8).max(100).optional(),
});
export async function GET() {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const orders = await prisma.order.findMany({
        where: { userId: session.userId },
        include: {
            items: true,
            payments: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ orders });
}
export async function POST(req) {
    const requestId = generateRequestId();
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please sign in to proceed with checkout." }, { status: 401 });
    }
    if (!checkRateLimit(`order:${session.userId}`, 15, 60_000).allowed) {
        await logEvent({
            requestId,
            severity: LogSeverity.WARN,
            category: LogCategory.SECURITY,
            message: "Order creation rate limit exceeded",
            userId: session.userId,
            userEmail: session.email,
            path: "/api/orders",
            method: "POST",
            statusCode: 429,
        });
        return NextResponse.json({ error: "Too many checkout requests. Please wait a moment." }, { status: 429 });
    }
    try {
        const body = await req.json();
        const parsed = createOrderSchema.safeParse(body);
        if (!parsed.success) {
            await logEvent({
                requestId,
                severity: LogSeverity.WARN,
                category: LogCategory.USER_ERROR,
                message: "Checkout form validation failed",
                userId: session.userId,
                userEmail: session.email,
                path: "/api/orders",
                method: "POST",
                statusCode: 400,
                metadata: { issues: parsed.error.issues.map((i) => i.message) },
            });
            return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid checkout details" }, { status: 400 });
        }
        const idempotencyKey = parsed.data.idempotencyKey || generateIdempotencyKey();
        // Return existing order if idempotency key was already processed (prevents double-charges)
        const existingOrder = await prisma.order.findUnique({
            where: { idempotencyKey },
            include: { items: true, payments: true },
        });
        if (existingOrder) {
            if (existingOrder.userId !== session.userId) {
                return NextResponse.json({ error: "Forbidden" }, { status: 403 });
            }
            const existingPayment = existingOrder.payments[0];
            return NextResponse.json({
                order: existingOrder,
                payment: existingPayment,
                gatewayMode: existingPayment?.gateway === "RAZORPAY" ? "RAZORPAY" : "SIMULATOR",
                razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || null,
                idempotentReplay: true,
            });
        }
        // Fetch cart strictly from DB — NEVER trust client prices
        const cartItems = await prisma.cartItem.findMany({
            where: { userId: session.userId },
            include: { product: true },
        });
        if (cartItems.length === 0) {
            return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
        }
        for (const item of cartItems) {
            if (!item.product.active || item.product.stock < item.quantity) {
                return NextResponse.json({ error: `Insufficient stock for ${item.product.title}.` }, { status: 400 });
            }
        }
        const totals = calculateOrderTotals(cartItems.map((item) => ({
            pricePaise: item.product.pricePaise,
            quantity: item.quantity,
        })));
        const orderNumber = generateOrderNumber();
        // Create order inside a DB transaction
        const order = await prisma.$transaction(async (tx) => {
            const created = await tx.order.create({
                data: {
                    orderNumber,
                    userId: session.userId,
                    status: OrderStatus.PENDING_PAYMENT,
                    subtotalPaise: totals.subtotalPaise,
                    taxPaise: totals.taxPaise,
                    shippingPaise: totals.shippingPaise,
                    totalPaise: totals.totalPaise,
                    idempotencyKey,
                    shippingName: parsed.data.shippingName,
                    shippingPhone: parsed.data.shippingPhone,
                    shippingAddress: parsed.data.shippingAddress,
                    shippingCity: parsed.data.shippingCity,
                    shippingPincode: parsed.data.shippingPincode,
                    notes: parsed.data.notes || null,
                    items: {
                        create: cartItems.map((ci) => ({
                            productId: ci.productId,
                            titleSnapshot: ci.product.title,
                            pricePaiseSnapshot: ci.product.pricePaise,
                            quantity: ci.quantity,
                        })),
                    },
                },
                include: { items: true },
            });
            return created;
        });
        // Create gateway order (real Razorpay if configured, else Simulator)
        let gatewayMode = "SIMULATOR";
        let gatewayOrderId;
        if (isRazorpayConfigured()) {
            const razorpay = getRazorpayClient();
            const rpOrder = await razorpay.orders.create({
                amount: order.totalPaise,
                currency: "INR",
                receipt: order.orderNumber,
                notes: {
                    orderId: order.id,
                    userId: session.userId,
                },
            });
            gatewayMode = "RAZORPAY";
            gatewayOrderId = rpOrder.id;
        }
        else if (isSimulatorEnabled()) {
            const simOrder = createSimulatorOrder(order.totalPaise, order.orderNumber);
            gatewayMode = "SIMULATOR";
            gatewayOrderId = simOrder.id;
        }
        else {
            throw new Error("Payment gateway is not configured.");
        }
        const payment = await prisma.payment.create({
            data: {
                orderId: order.id,
                gateway: gatewayMode,
                gatewayOrderId,
                status: PaymentStatus.PENDING,
                amountPaise: order.totalPaise,
                currency: "INR",
                metadata: {
                    orderNumber: order.orderNumber,
                    requestId,
                },
            },
        });
        await logEvent({
            requestId,
            severity: LogSeverity.INFO,
            category: LogCategory.PAYMENT,
            message: `Order created and ${gatewayMode} payment order initialized`,
            userId: session.userId,
            userEmail: session.email,
            orderId: order.id,
            paymentId: payment.id,
            path: "/api/orders",
            method: "POST",
            statusCode: 201,
            metadata: {
                orderNumber: order.orderNumber,
                gatewayMode,
                gatewayOrderId,
                totalPaise: order.totalPaise,
            },
        });
        return NextResponse.json({
            order,
            payment,
            gatewayMode,
            razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || null,
            requestId,
        }, { status: 201 });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        await logEvent({
            requestId,
            severity: LogSeverity.ERROR,
            category: LogCategory.PAYMENT_FAILURE,
            message: `Order creation failed: ${message}`,
            userId: session.userId,
            userEmail: session.email,
            path: "/api/orders",
            method: "POST",
            statusCode: 500,
            stack: err instanceof Error ? err.stack : null,
        });
        return NextResponse.json({ error: "Unable to initiate checkout right now.", requestId }, { status: 500 });
    }
}
