import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeScheduleEntries, parseScheduleCsv } from "@/lib/schedule";

export const dynamic = "force-dynamic";

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Endpoint not found" }, { status: 404 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { roles: true },
    });
    if (!user?.roles.some((r) => ["ADMIN", "OWNER"].includes(r))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const csvPath = path.join(process.cwd(), "schedule-informatika.csv");

    const csv = await readFile(csvPath, "utf8");

    const rawEntries = parseScheduleCsv(csv, "INFORMATIKA");

    const normalizedEntries = normalizeScheduleEntries(rawEntries);

    const classB = normalizedEntries.filter((entry) => entry.semester === 1 && entry.classCode === "B");

    return NextResponse.json({
      success: true,

      rawEntries: rawEntries.length,

      normalizedEntries: normalizedEntries.length,

      semester1ClassB: {
        total: classB.length,
        entries: classB,
      },

      examples: {
        fisika: normalizedEntries.filter((entry) => entry.courseName === "Fisika" && entry.semester === 1 && entry.classCode === "B"),

        bahasaIndonesia: normalizedEntries.filter((entry) => entry.courseName === "Bahasa Indonesia" && entry.semester === 1 && entry.classCode === "B"),

        konsepPemrograman: normalizedEntries.filter((entry) => entry.courseName === "Konsep Pemrograman" && entry.semester === 1 && entry.classCode === "B"),
      },
    });
  } catch (error) {
    console.error("[GET /api/schedule/test]", error);

    return NextResponse.json(
      {
        success: false,
        error: "Parser test gagal.",
      },
      {
        status: 500,
      },
    );
  }
}
