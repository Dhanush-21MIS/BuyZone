import { NextResponse } from "next/server";
import { LogCategory, LogSeverity } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logEvent } from "@/lib/logger";
import { generateRequestId } from "@/lib/security";

export async function GET(req) {
  const requestId = generateRequestId();
  try {
    const category = req.nextUrl.searchParams.get("category");
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const maxPrice = req.nextUrl.searchParams.get("maxPrice");
    const minRating = req.nextUrl.searchParams.get("minRating");
    const sort = req.nextUrl.searchParams.get("sort") || "featured";

    const maxPricePaise = maxPrice ? Number(maxPrice) * 100 : null;
    const minRatingNum = minRating ? Number(minRating) : null;

    let orderBy = { createdAt: "asc" };
    if (sort === "price_asc") orderBy = { pricePaise: "asc" };
    else if (sort === "price_desc") orderBy = { pricePaise: "desc" };
    else if (sort === "rating_desc") orderBy = { rating: "desc" };

    const products = await prisma.product.findMany({
      where: {
        active: true,
        ...(category && category !== "All" ? { category } : {}),
        ...(maxPricePaise && Number.isFinite(maxPricePaise)
          ? { pricePaise: { lte: maxPricePaise } }
          : {}),
        ...(minRatingNum && Number.isFinite(minRatingNum)
          ? { rating: { gte: minRatingNum } }
          : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q } },
                { description: { contains: q } },
                { category: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy,
    });

    const categoriesRaw = await prisma.product.findMany({
      where: { active: true },
      select: { category: true },
      distinct: ["category"],
    });

    return NextResponse.json({
      products,
      categories: ["All", ...categoriesRaw.map((c) => c.category)],
    });
  } catch (err) {
    await logEvent({
      requestId,
      severity: LogSeverity.ERROR,
      category: LogCategory.API_BUG,
      message: "Failed to load products",
      path: "/api/products",
      method: "GET",
      statusCode: 500,
      stack: err instanceof Error ? err.stack : null,
    });
    return NextResponse.json(
      { error: "Failed to load products", requestId },
      { status: 500 }
    );
  }
}
