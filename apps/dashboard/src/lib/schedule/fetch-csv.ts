import type { Prodi } from "./types";

import { getScheduleSource, type ScheduleSource } from "./sources";
import { getDynamicScheduleSource } from "@/lib/settings";
import { buildGoogleSheetCsvExportUrl, fetchAllowedGoogleUrlText } from "@/lib/google-sheets-fetch";

export async function fetchScheduleCsv(source: ScheduleSource): Promise<string> {
  const url = buildGoogleSheetCsvExportUrl(source.spreadsheetId, source.gid);

  const response = await fetchAllowedGoogleUrlText(url, {
    Accept: "text/csv,text/plain,*/*",
  });

  if (!response.ok) {
    throw new Error(`Gagal mengambil ${source.label}: HTTP ${response.status}`);
  }

  const csv = response.text;

  if (!csv.trim()) {
    throw new Error(`${source.label} mengembalikan CSV kosong.`);
  }

  return csv;
}

export async function fetchScheduleCsvByProdi(prodi: Prodi): Promise<string> {
  const dynamicSource = await getDynamicScheduleSource(prodi);
  const source = dynamicSource ?? getScheduleSource(prodi);

  if (!source) {
    throw new Error(`Belum ada sumber jadwal untuk prodi ${prodi}.`);
  }

  return fetchScheduleCsv(source);
}

