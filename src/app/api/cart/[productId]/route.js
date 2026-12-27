import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
const updateSchema = z.object({
    quantity: z.number().int().min(0).max(20),
});
export async function PATCH(req, context) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { productId } = await context.params;
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
        return NextResponse.json({ error: "Invalid quantity" }, { status: 400 });
    }
    if (parsed.data.quantity === 0) {
        await prisma.cartItem.deleteMany({
            where: { userId: session.userId, productId },
        });
        return NextResponse.json({ removed: true });
    }
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) {
        return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    const item = await prisma.cartItem.update({
        where: {
            userId_productId: {
                userId: session.userId,
                productId,
            },
        },
        data: { quantity: Math.min(product.stock, parsed.data.quantity) },
        include: { product: true },
    });
    return NextResponse.json({ item });
}
export async function DELETE(_req, context) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { productId } = await context.params;
    await prisma.cartItem.deleteMany({
        where: { userId: session.userId, productId },
    });
    return NextResponse.json({ ok: true });
}
