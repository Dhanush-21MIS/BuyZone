import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export async function GET(_req, context) {
    const { slug } = await context.params;
    const product = await prisma.product.findUnique({ where: { slug } });
    if (!product || !product.active) {
        return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json({ product });
}
