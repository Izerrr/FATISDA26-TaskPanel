import { prisma } from "@/lib/prisma";
import { getDynamicExamSource } from "@/lib/settings";
import { buildGoogleSheetCsvExportUrl, fetchAllowedGoogleUrlText } from "@/lib/google-sheets-fetch";
import type { Prodi } from "@/types";
import { parseExamCsv } from "./parse-exam";
import { DEFAULT_EXAM_SOURCES } from "./constants";

export interface SyncExamOptions {
  prodi?: Prodi;
  examType?: "UTS" | "UAS";
  spreadsheetId?: string;
  gid?: string;
}

export interface SyncExamResult {
  prodi: Prodi;
  type: "UTS" | "UAS";
  totalCount: number;
  syncedAt: Date;
}

export async function fetchGoogleSheetCsv(url: string): Promise<string> {
  const response = await fetchAllowedGoogleUrlText(url, {
    Accept: "text/csv,text/plain,*/*",
  });
  if (!response.ok) {
    throw new Error(`Gagal mengunduh spreadsheet. Status code: ${response.status}`);
  }
  return response.text;
}

export async function syncExamSchedule(options: SyncExamOptions = {}): Promise<SyncExamResult> {
  const prodi: Prodi = options.prodi ?? "INFORMATIKA";
  const examType: "UTS" | "UAS" = options.examType ?? "UTS";

  // Find source configuration (dynamic DB setting -> static default)
  const dynamicSource = await getDynamicExamSource(prodi, examType);
  const defaultSource = DEFAULT_EXAM_SOURCES.find((s) => s.prodi === prodi && s.type === examType);
  const spreadsheetId = options.spreadsheetId || dynamicSource?.spreadsheetId || defaultSource?.spreadsheetId;
  const gid = options.gid || dynamicSource?.gid || defaultSource?.gid || "0";

  if (!spreadsheetId) {
    throw new Error(`Sumber spreadsheet jadwal ${examType} untuk prodi ${prodi} belum dikonfigurasi.`);
  }

  const exportUrl = buildGoogleSheetCsvExportUrl(spreadsheetId, gid);

  console.log(`[ExamSync] Fetching ${examType} schedule for ${prodi}`);
  const csvContent = await fetchGoogleSheetCsv(exportUrl);

  const records = parseExamCsv(csvContent, prodi, examType);
  console.log(`[ExamSync] Parsed ${records.length} exam records for ${prodi} (${examType})`);

  if (records.length === 0) {
    throw new Error(`Tidak ada data jadwal ${examType} yang berhasil diekstrak dari spreadsheet.`);
  }

  const syncedAt = new Date();

  // Database transaction with advisory lock: wipe old records for (prodi, type) and insert new ones
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`exam:${prodi}:${examType}`}))`;

    await tx.examSchedule.deleteMany({
      where: {
        prodi,
        type: examType,
      },
    });

    await tx.examSchedule.createMany({
      data: records.map((rec) => ({
        type: rec.type,
        prodi: rec.prodi,
        semester: rec.semester,
        kelas: rec.kelas,
        courseName: rec.courseName,
        date: rec.date,
        dateStr: rec.dateStr,
        dayName: rec.dayName,
        dayNum: rec.dayNum,
        startTime: rec.startTime,
        endTime: rec.endTime,
        room: rec.room,
        rawText: rec.rawText,
        sourceSlots: rec.sourceSlots,
        createdAt: syncedAt,
        updatedAt: syncedAt,
      })),
    });
  });

  return {
    prodi,
    type: examType,
    totalCount: records.length,
    syncedAt,
  };
}

