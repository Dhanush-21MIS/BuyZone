import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

function csvCell(value) {
  if (value === null || value === undefined) return '""';
  const str = String(value).replace(/"/g, '""');
  return `"${str}"`;
}

export async function GET(req) {
  const session = await getSession();
  if (!session || session.role !== Role.ADMIN) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const severity = req.nextUrl.searchParams.get("severity");
  const category = req.nextUrl.searchParams.get("category");
  const q = req.nextUrl.searchParams.get("q")?.trim();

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
    take: 2000,
  });

  const headers = [
    "Timestamp",
    "Severity",
    "Category",
    "RequestID",
    "Message",
    "UserEmail",
    "OrderID",
    "PaymentID",
    "ErrorCode",
    "Path",
    "Method",
    "StatusCode",
    "LogFile",
  ];

  const rows = logs.map((l) =>
    [
      csvCell(l.createdAt.toISOString()),
      csvCell(l.severity),
      csvCell(l.category),
      csvCell(l.requestId),
      csvCell(l.message),
      csvCell(l.userEmail || ""),
      csvCell(l.orderId || ""),
      csvCell(l.paymentId || ""),
      csvCell(l.errorCode || ""),
      csvCell(l.path || ""),
      csvCell(l.method || ""),
      csvCell(l.statusCode ?? ""),
      csvCell(l.filePath || ""),
    ].join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");
  const fileName = `buyzone-logs-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
