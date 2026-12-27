import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { readSafeLogFile } from "@/lib/logger";
export async function GET(req) {
    const session = await getSession();
    if (!session || session.role !== Role.ADMIN) {
        return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }
    const name = req.nextUrl.searchParams.get("name") || "";
    const download = req.nextUrl.searchParams.get("download") === "1";
    const content = readSafeLogFile(name);
    if (content === null) {
        return NextResponse.json({ error: "Log file not found" }, { status: 404 });
    }
    if (download) {
        return new NextResponse(content, {
            status: 200,
            headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Content-Disposition": `attachment; filename="${name}"`,
            },
        });
    }
    const lines = content
        .split("\n")
        .filter((l) => l.trim().length > 0)
        .reverse()
        .slice(0, 300);
    return NextResponse.json({ fileName: name, lines, totalLines: lines.length });
}
