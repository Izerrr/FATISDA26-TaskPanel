import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getServerSession } from "next-auth";
import { Prodi } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { syncExamSchedule } from "@/lib/schedule/exam/sync-exam";
import { isValidGoogleSheetGid, isValidGoogleSheetId } from "@/lib/url-safety";

export const dynamic = "force-dynamic";

const VALID_PRODIS = new Set<string>(Object.values(Prodi));

function verifyCronSecretHeader(authHeader: string | null, cronSecret?: string): boolean {
  const secret = cronSecret?.trim();
  if (!secret || !authHeader) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  return handleSync(request);
}

export async function GET(request: NextRequest) {
  return handleSync(request);
}

async function handleSync(request: NextRequest) {
  try {
    // 1. Check Cron Secret in constant time if triggered by external cron
    const authHeader = request.headers.get("authorization");
    const isCronAuthorized = verifyCronSecretHeader(authHeader, process.env.CRON_SECRET);

    if (!isCronAuthorized) {
      // 2. Check session and admin role
      const session = await getServerSession(authOptions);
      if (!session?.user?.id) {
        return NextResponse.json(
          { success: false, error: "Unauthorized. Sesi login diperlukan." },
          { status: 401 },
        );
      }

      const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { roles: true },
      });

      const isManager = Boolean(user?.roles.some((r) => ["ADMIN", "OWNER"].includes(r)));
      if (!isManager) {
        return NextResponse.json(
          {
            success: false,
            error: "Akses ditolak. Hanya Admin yang dapat memicu sinkronisasi jadwal ujian.",
          },
          { status: 403 },
        );
      }
    }

    // Parse options from query params or body
    let body: Record<string, unknown> = {};
    if (request.method === "POST") {
      const parsed = await request.json().catch(() => null);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    }

    const { searchParams } = request.nextUrl;
    const rawProdi = (typeof body.prodi === "string" ? body.prodi : searchParams.get("prodi") || "INFORMATIKA").trim();
    if (!VALID_PRODIS.has(rawProdi)) {
      return NextResponse.json({ success: false, error: "Program studi tidak valid." }, { status: 400 });
    }
    const prodi = rawProdi as Prodi;

    const rawType = typeof body.type === "string" ? body.type : searchParams.get("type") || "UTS";
    const examType = rawType.toUpperCase() === "UAS" ? "UAS" : "UTS";

    const rawSpreadsheetId = typeof body.spreadsheetId === "string" ? body.spreadsheetId.trim() : searchParams.get("spreadsheetId")?.trim();
    const rawGid = typeof body.gid === "string" ? body.gid.trim() : searchParams.get("gid")?.trim();

    if (rawSpreadsheetId && !isValidGoogleSheetId(rawSpreadsheetId)) {
      return NextResponse.json({ success: false, error: "Spreadsheet ID tidak valid." }, { status: 400 });
    }
    if (rawGid && !isValidGoogleSheetGid(rawGid)) {
      return NextResponse.json({ success: false, error: "GID sheet harus berupa angka." }, { status: 400 });
    }

    const result = await syncExamSchedule({
      prodi,
      examType,
      spreadsheetId: rawSpreadsheetId || undefined,
      gid: rawGid || undefined,
    });

    return NextResponse.json({
      success: true,
      message: `${result.totalCount} sesi ujian ${result.type} berhasil disinkronkan untuk ${result.prodi}.`,
      ...result,
    });
  } catch (error) {
    console.error("[POST/GET /api/schedule/exam/sync]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Gagal melakukan sinkronisasi jadwal ujian.",
      },
      { status: 500 },
    );
  }
}

