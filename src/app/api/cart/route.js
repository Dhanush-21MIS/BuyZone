import { NextResponse } from "next/server";
import { z } from "zod";
import { LogCategory, LogSeverity } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { calculateOrderTotals } from "@/lib/money";
import { logEvent } from "@/lib/logger";
import { generateRequestId } from "@/lib/security";
const addCartSchema = z.object({
    productId: z.string().min(1),
    quantity: z.number().int().min(1).max(20).default(1),
});
export async function GET() {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({
            items: [],
            totals: calculateOrderTotals([]),
        });
    }
    const items = await prisma.cartItem.findMany({
        where: { userId: session.userId },
        include: { product: true },
        orderBy: { createdAt: "asc" },
    });
    const totals = calculateOrderTotals(items.map((item) => ({
        pricePaise: item.product.pricePaise,
        quantity: item.quantity,
    })));
    return NextResponse.json({ items, totals });
}
export async function POST(req) {
    const requestId = generateRequestId();
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please sign in to add items to your cart." }, { status: 401 });
    }
    try {
        const body = await req.json();
        const parsed = addCartSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: "Invalid cart request." }, { status: 400 });
        }
        const product = await prisma.product.findUnique({
            where: { id: parsed.data.productId },
        });
        if (!product || !product.active) {
            return NextResponse.json({ error: "Product not found." }, { status: 404 });
        }
        const existing = await prisma.cartItem.findUnique({
            where: {
                userId_productId: {
                    userId: session.userId,
                    productId: parsed.data.productId,
                },
            },
        });
        const newQuantity = Math.min(product.stock, (existing?.quantity || 0) + parsed.data.quantity);
        const item = await prisma.cartItem.upsert({
            where: {
                userId_productId: {
                    userId: session.userId,
                    productId: parsed.data.productId,
                },
            },
            update: { quantity: newQuantity },
            create: {
                userId: session.userId,
                productId: parsed.data.productId,
                quantity: newQuantity,
            },
            include: { product: true },
        });
        return NextResponse.json({ item }, { status: 201 });
    }
    catch (err) {
        await logEvent({
            requestId,
            severity: LogSeverity.ERROR,
            category: LogCategory.API_BUG,
            message: "Failed updating cart",
            userId: session.userId,
            userEmail: session.email,
            path: "/api/cart",
            method: "POST",
            statusCode: 500,
            stack: err instanceof Error ? err.stack : null,
        });
        return NextResponse.json({ error: "Unable to update cart right now.", requestId }, { status: 500 });
    }
}
