import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { listLogFiles } from "@/lib/logger";
export async function GET(req) {
    const session = await getSession();
    if (!session || session.role !== Role.ADMIN) {
        return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }
    const severity = req.nextUrl.searchParams.get("severity");
    const category = req.nextUrl.searchParams.get("category");
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const limit = Math.min(200, Number(req.nextUrl.searchParams.get("limit") || 100));
    const logs = await prisma.systemLog.findMany({
        where: {
            ...(severity ? { severity } : {}),
            ...(category ? { category } : {}),
            ...(q
                ? {
                    OR: [
                        { message: { contains: q } },
                        { requestId: { contains: q } },
                        { orderId: { contains: q } },
                        { userEmail: { contains: q } },
                        { errorCode: { contains: q } },
                    ],
                }
                : {}),
        },
        orderBy: { createdAt: "desc" },
        take: limit,
    });
    const files = listLogFiles();
    return NextResponse.json({ logs, files });
}
