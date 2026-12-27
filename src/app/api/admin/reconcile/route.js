import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { LogCategory, LogSeverity, OrderStatus, PaymentStatus, Role, } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { logEvent } from "@/lib/logger";
import { getRazorpayClient, isRazorpayConfigured } from "@/lib/razorpay";
import { generateRequestId } from "@/lib/security";
const reconcileSchema = z.object({
    paymentId: z.string().min(1),
    action: z.enum(["MARK_PAID_RECOVERED", "INITIATE_REFUND"]),
    note: z.string().max(300).optional(),
});
export async function POST(req) {
    const requestId = generateRequestId();
    const session = await getSession();
    if (!session || session.role !== Role.ADMIN) {
        return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }
    try {
        const body = await req.json();
        const parsed = reconcileSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: "Invalid request" }, { status: 400 });
        }
        const payment = await prisma.payment.findUnique({
            where: { id: parsed.data.paymentId },
            include: { order: { include: { items: true } } },
        });
        if (!payment) {
            return NextResponse.json({ error: "Payment not found" }, { status: 404 });
        }
        const previousStatus = payment.status;
        if (parsed.data.action === "MARK_PAID_RECOVERED") {
            await prisma.$transaction(async (tx) => {
                await tx.payment.update({
                    where: { id: payment.id },
                    data: {
                        status: PaymentStatus.CAPTURED,
                        amountDeducted: true,
                        signatureVerified: true,
                        lastCheckedAt: new Date(),
                    },
                });
                await tx.order.update({
                    where: { id: payment.orderId },
                    data: { status: OrderStatus.PAID },
                });
                await tx.reconciliationEvent.create({
                    data: {
                        orderId: payment.orderId,
                        paymentId: payment.id,
                        scenario: "MANUAL_RECONCILIATION_RECOVERY",
                        previousStatus,
                        newStatus: PaymentStatus.CAPTURED,
                        actionTaken: "RECOVERED_TO_PAID",
                        resolved: true,
                        resolvedBy: session.email,
                        note: parsed.data.note ||
                            "Admin verified debit and recovered order to PAID.",
                    },
                });
            });
            await logEvent({
                requestId,
                severity: LogSeverity.INFO,
                category: LogCategory.RECONCILIATION,
                message: `Admin recovered stuck payment ${payment.id} to PAID`,
                userId: session.userId,
                userEmail: session.email,
                orderId: payment.orderId,
                paymentId: payment.id,
                path: "/api/admin/reconcile",
                method: "POST",
                statusCode: 200,
            });
            return NextResponse.json({
                ok: true,
                status: PaymentStatus.CAPTURED,
                message: "Order recovered and marked PAID.",
            });
        }
        // INITIATE_REFUND
        let refundId = `rfnd_sim_${crypto.randomBytes(5).toString("hex")}`;
        if (payment.gateway === "RAZORPAY" &&
            isRazorpayConfigured() &&
            payment.gatewayPaymentId) {
            const razorpay = getRazorpayClient();
            const refund = await razorpay.payments.refund(payment.gatewayPaymentId, {
                amount: payment.amountPaise,
                notes: {
                    orderId: payment.orderId,
                    reason: parsed.data.note || "Amount deducted without confirmation",
                },
            });
            refundId = refund.id;
        }
        await prisma.$transaction(async (tx) => {
            await tx.payment.update({
                where: { id: payment.id },
                data: {
                    status: PaymentStatus.REFUNDED,
                    refundId,
                    refundStatus: "processed",
                    lastCheckedAt: new Date(),
                },
            });
            await tx.order.update({
                where: { id: payment.orderId },
                data: { status: OrderStatus.REFUNDED },
            });
            await tx.reconciliationEvent.create({
                data: {
                    orderId: payment.orderId,
                    paymentId: payment.id,
                    scenario: "AMOUNT_DEDUCTED_REFUNDED",
                    previousStatus,
                    newStatus: PaymentStatus.REFUNDED,
                    actionTaken: `REFUND_INITIATED (${refundId})`,
                    resolved: true,
                    resolvedBy: session.email,
                    note: parsed.data.note ||
                        "Refund initiated for unconfirmed/deducted transaction.",
                },
            });
        });
        await logEvent({
            requestId,
            severity: LogSeverity.WARN,
            category: LogCategory.RECONCILIATION,
            message: `Refund ${refundId} issued for payment ${payment.id}`,
            userId: session.userId,
            userEmail: session.email,
            orderId: payment.orderId,
            paymentId: payment.id,
            path: "/api/admin/reconcile",
            method: "POST",
            statusCode: 200,
            metadata: { refundId, amountPaise: payment.amountPaise },
        });
        return NextResponse.json({
            ok: true,
            status: PaymentStatus.REFUNDED,
            refundId,
            message: `Refund initiated successfully (Ref: ${refundId}).`,
        });
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        await logEvent({
            requestId,
            severity: LogSeverity.ERROR,
            category: LogCategory.RECONCILIATION,
            message: `Admin reconcile action failed: ${msg}`,
            userId: session.userId,
            userEmail: session.email,
            stack: err instanceof Error ? err.stack : null,
        });
        return NextResponse.json({ error: "Reconciliation action failed." }, { status: 500 });
    }
}
