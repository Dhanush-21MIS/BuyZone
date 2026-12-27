import { NextResponse } from "next/server";
import { LogCategory, LogSeverity, OrderStatus, PaymentStatus, Role, } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { cleanupOldLogFiles, logEvent } from "@/lib/logger";
import { getRazorpayClient, isRazorpayConfigured } from "@/lib/razorpay";
import { generateRequestId } from "@/lib/security";
/**
 * Loops through all PENDING / AMOUNT_DEDUCTED_UNCONFIRMED payments,
 * checks live gateway status (when Razorpay is configured),
 * auto-recovers captured orders to PAID, and cleans up expired log files.
 */
export async function POST() {
    const requestId = generateRequestId();
    const session = await getSession();
    if (!session || session.role !== Role.ADMIN) {
        return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }
    try {
        const stuckPayments = await prisma.payment.findMany({
            where: {
                status: {
                    in: [PaymentStatus.PENDING, PaymentStatus.AMOUNT_DEDUCTED_UNCONFIRMED],
                },
            },
            include: { order: { select: { id: true, orderNumber: true } } },
            take: 100,
        });
        let checked = 0;
        let recovered = 0;
        let stillUnconfirmed = 0;
        const razorpay = isRazorpayConfigured() ? getRazorpayClient() : null;
        for (const payment of stuckPayments) {
            checked += 1;
            if (payment.gateway === "RAZORPAY" && razorpay && payment.gatewayOrderId) {
                try {
                    const rpPayments = await razorpay.orders.fetchPayments(payment.gatewayOrderId);
                    const captured = rpPayments.items.find((p) => p.status === "captured");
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
                                where: { id: payment.orderId },
                                data: { status: OrderStatus.PAID },
                            }),
                            prisma.reconciliationEvent.create({
                                data: {
                                    orderId: payment.orderId,
                                    paymentId: payment.id,
                                    scenario: "AUTO_RECONCILE_JOB_RECOVERY",
                                    previousStatus: payment.status,
                                    newStatus: PaymentStatus.CAPTURED,
                                    actionTaken: "AUTO_RECOVERED_TO_PAID",
                                    resolved: true,
                                    resolvedBy: session.email,
                                    note: `Auto-recovered via Razorpay API (${captured.id}).`,
                                },
                            }),
                        ]);
                        recovered += 1;
                        continue;
                    }
                }
                catch {
                    // Continue checking remaining payments
                }
            }
            await prisma.payment.update({
                where: { id: payment.id },
                data: { lastCheckedAt: new Date() },
            });
            stillUnconfirmed += 1;
        }
        const cleanedLogFiles = cleanupOldLogFiles();
        await logEvent({
            requestId,
            severity: stillUnconfirmed > 0 ? LogSeverity.WARN : LogSeverity.INFO,
            category: LogCategory.RECONCILIATION,
            message: `Auto-reconciliation ran: checked ${checked}, recovered ${recovered}, still pending ${stillUnconfirmed}, pruned ${cleanedLogFiles} old log files`,
            userId: session.userId,
            userEmail: session.email,
            path: "/api/admin/auto-reconcile",
            method: "POST",
            statusCode: 200,
            metadata: { checked, recovered, stillUnconfirmed, cleanedLogFiles },
        });
        return NextResponse.json({
            ok: true,
            checked,
            recovered,
            stillUnconfirmed,
            cleanedLogFiles,
            message: `Checked ${checked} payment(s): ${recovered} recovered to PAID, ${stillUnconfirmed} still awaiting review/refund.`,
        });
    }
    catch (err) {
        await logEvent({
            requestId,
            severity: LogSeverity.ERROR,
            category: LogCategory.RECONCILIATION,
            message: "Auto-reconciliation job failed",
            userId: session.userId,
            userEmail: session.email,
            stack: err instanceof Error ? err.stack : null,
        });
        return NextResponse.json({ error: "Auto-reconciliation failed." }, { status: 500 });
    }
}
