import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
export async function GET(_req, context) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const order = await prisma.order.findUnique({
        where: { id },
        include: {
            items: { include: { product: true } },
            payments: { orderBy: { createdAt: "desc" } },
            reconciliationEvents: { orderBy: { createdAt: "desc" } },
        },
    });
    if (!order) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    if (order.userId !== session.userId && session.role !== Role.ADMIN) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({ order });
}
