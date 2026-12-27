import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ProductDetailClient } from "@/components/ProductDetailClient";
export const dynamic = "force-dynamic";
export default async function ProductPage({ params, }) {
    const { slug } = await params;
    const product = await prisma.product.findUnique({ where: { slug } });
    if (!product || !product.active) {
        notFound();
    }
    return <ProductDetailClient product={product}/>;
}
