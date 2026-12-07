import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { Prodi } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildGoogleSheetCsvExportUrl, fetchAllowedGoogleUrlText } from "@/lib/google-sheets-fetch";
import { isValidGoogleSheetGid, isValidGoogleSheetId } from "@/lib/url-safety";
import { parseExamCsv } from "@/lib/schedule/exam/parse-exam";
import { normalizeScheduleEntries, parseScheduleCsv } from "@/lib/schedule";

export const dynamic = "force-dynamic";

const VALID_PRODIS = new Set<string>(Object.values(Prodi));

export async function POST(request: NextRequest) {
  try {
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
        { success: false, error: "Akses ditolak." },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Payload tidak valid." }, { status: 400 });
    }
    const spreadsheetId = typeof body.spreadsheetId === "string" ? body.spreadsheetId.trim() : "";
    const gid = typeof body.gid === "string" && body.gid.trim() ? body.gid.trim() : "0";
    const mode = body.mode === "exam" ? "exam" : "schedule";
    const rawProdi = typeof body.prodi === "string" ? body.prodi.trim() : "INFORMATIKA";
    if (!VALID_PRODIS.has(rawProdi)) {
      return NextResponse.json({ success: false, error: "Program studi tidak valid." }, { status: 400 });
    }
    const prodi = rawProdi as Prodi;
    const examType = body.examType === "UAS" ? "UAS" : "UTS";

    if (!isValidGoogleSheetId(spreadsheetId)) {
      return NextResponse.json(
        { success: false, error: "Spreadsheet ID Google Sheets tidak valid." },
        { status: 400 },
      );
    }
    if (!isValidGoogleSheetGid(gid)) {
      return NextResponse.json(
        { success: false, error: "GID Google Sheets harus berupa angka." },
        { status: 400 },
      );
    }

    const exportUrl = buildGoogleSheetCsvExportUrl(spreadsheetId, gid);
    const res = await fetchAllowedGoogleUrlText(exportUrl);
    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: `Google Sheets merespons status HTTP ${res.status}.` },
        { status: 400 },
      );
    }
    const csvContent = res.text;

    if (!csvContent.trim()) {
      return NextResponse.json(
        { success: false, error: "Spreadsheet merespons dengan file CSV kosong." },
        { status: 400 },
      );
    }

    if (/<!doctype html>|<html/i.test(csvContent.slice(0, 300))) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Spreadsheet tidak dapat diakses publik (merespons halaman login HTML). Pastikan akses diset ke 'Anyone with the link can view'.",
        },
        { status: 400 },
      );
    }

    const lines = csvContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
    let parsedCount = 0;

    if (mode === "exam") {
      const records = parseExamCsv(csvContent, prodi, examType);
      parsedCount = records.length;
    } else {
      const raw = parseScheduleCsv(csvContent, prodi);
      const normalized = normalizeScheduleEntries(raw);
      parsedCount = normalized.length;
    }

    return NextResponse.json({
      success: true,
      lineCount: lines.length,
      parsedCount,
      message:
        parsedCount > 0
          ? `Koneksi valid! Berhasil membaca ${lines.length} baris CSV (${parsedCount} sesi terdeteksi).`
          : `Koneksi CSV berhasil (${lines.length} baris), namun format kolom menghasilkan 0 sesi jadwal. Pastikan GID tab sudah tepat.`,
    });
  } catch (error) {
    console.error("[POST /api/admin/settings/test-sheet]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Gagal menguji koneksi ke Google Sheets.",
      },
      { status: 500 },
    );
  }
}

