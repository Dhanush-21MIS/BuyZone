import { NextResponse } from "next/server";
import { LogSeverity, OrderStatus, PaymentStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { listLogFiles } from "@/lib/logger";
export async function GET() {
    const session = await getSession();
    if (!session || session.role !== Role.ADMIN) {
        return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }
    const [totalOrders, paidOrders, failedPayments, stuckPayments, refundedPayments, criticalLogs, totalLogs, reconciliationEvents, problemPayments, paidOrdersSum, webhookEvents,] = await Promise.all([
        prisma.order.count(),
        prisma.order.count({ where: { status: OrderStatus.PAID } }),
        prisma.payment.count({ where: { status: PaymentStatus.FAILED } }),
        prisma.payment.count({
            where: {
                status: {
                    in: [PaymentStatus.AMOUNT_DEDUCTED_UNCONFIRMED, PaymentStatus.PENDING],
                },
            },
        }),
        prisma.payment.count({ where: { status: PaymentStatus.REFUNDED } }),
        prisma.systemLog.count({ where: { severity: LogSeverity.CRITICAL } }),
        prisma.systemLog.count(),
        prisma.reconciliationEvent.findMany({
            include: {
                order: { select: { orderNumber: true, totalPaise: true, status: true } },
                payment: {
                    select: {
                        gateway: true,
                        gatewayPaymentId: true,
                        status: true,
                        amountDeducted: true,
                        refundId: true,
                        method: true,
                    },
                },
            },
            orderBy: { createdAt: "desc" },
            take: 30,
        }),
        prisma.payment.findMany({
            where: {
                status: {
                    in: [
                        PaymentStatus.AMOUNT_DEDUCTED_UNCONFIRMED,
                        PaymentStatus.PENDING,
                        PaymentStatus.FAILED,
                        PaymentStatus.REFUNDED,
                    ],
                },
            },
            include: {
                order: {
                    select: {
                        id: true,
                        orderNumber: true,
                        totalPaise: true,
                        status: true,
                        user: { select: { name: true, email: true } },
                    },
                },
            },
            orderBy: { updatedAt: "desc" },
            take: 30,
        }),
        prisma.order.aggregate({
            where: { status: OrderStatus.PAID },
            _sum: { totalPaise: true },
        }),
        prisma.webhookEvent.findMany({
            orderBy: { receivedAt: "desc" },
            take: 20,
        }),
    ]);
    const logFiles = listLogFiles();
    return NextResponse.json({
        stats: {
            totalOrders,
            paidOrders,
            revenuePaise: paidOrdersSum._sum.totalPaise || 0,
            failedPayments,
            stuckPayments,
            refundedPayments,
            criticalLogs,
            totalLogs,
            logFileCount: logFiles.length,
        },
        problemPayments,
        reconciliationEvents,
        webhookEvents,
        logFiles,
    });
}
