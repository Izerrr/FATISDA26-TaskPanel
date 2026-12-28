import type { ExamGuideline, ExamNatureType, ExamType, Kelas, Prodi } from "@/types";

export interface ExamNatureOption {
  value: ExamNatureType;
  label: string;
  shortLabel: string;
  badgeClass: string;
  defaultFormatText: string;
}

export const EXAM_NATURE_OPTIONS: readonly ExamNatureOption[] = [
  {
    value: "OPEN_BOOK",
    label: "📖 Open Book / Bebas Catatan",
    shortLabel: "Open Book",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300",
    defaultFormatText: "Open book / diperbolehkan membawa catatan",
  },
  {
    value: "CLOSE_BOOK",
    label: "🔒 Close Book (Tertutup)",
    shortLabel: "Close Book",
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300",
    defaultFormatText: "Close book (ujian tertulis luring tanpa catatan)",
  },
  {
    value: "ONLINE",
    label: "💻 Ujian Online",
    shortLabel: "Online",
    badgeClass:
      "border-blue-200 bg-blue-50 text-[#1D4ED8] dark:border-[#2563EB]/30 dark:bg-[#2563EB]/15 dark:text-blue-300",
    defaultFormatText: "ONLINE",
  },
  {
    value: "PROJECT",
    label: "📄 Penugasan / Proyek / Artikel",
    shortLabel: "Proyek / Non-Tulis",
    badgeClass:
      "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/70 dark:bg-violet-950/50 dark:text-violet-300",
    defaultFormatText: "Penugasan proyek akhir / luaran artikel (non-ujian tulis)",
  },
  {
    value: "PRESENTATION",
    label: "🎤 Presentasi Proyek",
    shortLabel: "Presentasi",
    badgeClass:
      "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300",
    defaultFormatText: "Presentasi Proyek / Tugas Akhir",
  },
  {
    value: "PENDING",
    label: "⏳ Menunggu Info Dosen",
    shortLabel: "Menunggu Info",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300",
    defaultFormatText: "Menunggu info dari dosen",
  },
  {
    value: "OTHER",
    label: "📝 Ketentuan Khusus",
    shortLabel: "Ketentuan Khusus",
    badgeClass:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-white/10 dark:bg-[#161920] dark:text-slate-300",
    defaultFormatText: "",
  },
];

export const VALID_EXAM_NATURES = new Set<ExamNatureType>(
  EXAM_NATURE_OPTIONS.map((o) => o.value),
);

export const PRODI_DISPLAY_LABELS: Record<Prodi, string> = {
  INFORMATIKA: "Informatika",
  SAINS_DATA: "Sains Data",
  INFORMATIKA_PSDKU_KEBUMEN: "Informatika PSDKU Kebumen",
};

export function getExamNatureMeta(natureType?: string | null): ExamNatureOption {
  const found = EXAM_NATURE_OPTIONS.find((o) => o.value === natureType);
  return found ?? EXAM_NATURE_OPTIONS[6];
}

export function normalizeExamCourseKey(courseName: string): string {
  return courseName.trim().toLowerCase().replace(/\s+/g, " ");
}

export function examGuidelineSettingKey(
  type: ExamType,
  prodi: Prodi,
  semester: number,
  kelas: Kelas,
): string {
  return `exam_guidelines:${type}:${prodi}:${semester}:${kelas}`;
}

export function hasFilledExamGuideline(g?: ExamGuideline | null): boolean {
  if (!g) return false;
  return Boolean(
    g.examFormat.trim() ||
      g.materialScope.trim() ||
      g.equipmentNotes.trim() ||
      g.natureType !== "PENDING",
  );
}

export function sanitizeExamGuidelineMap(raw: unknown): Record<string, ExamGuideline> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }

  const out: Record<string, ExamGuideline> = {};
  for (const [k, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const item = value as Record<string, unknown>;
    const courseName =
      typeof item.courseName === "string" && item.courseName.trim()
        ? item.courseName.trim().slice(0, 120)
        : k.slice(0, 120);
    const key = normalizeExamCourseKey(courseName);
    if (!key) continue;

    const rawNature = typeof item.natureType === "string" ? item.natureType : "OTHER";
    const natureType: ExamNatureType = VALID_EXAM_NATURES.has(rawNature as ExamNatureType)
      ? (rawNature as ExamNatureType)
      : "OTHER";

    out[key] = {
      courseKey: key,
      courseName,
      natureType,
      examFormat: typeof item.examFormat === "string" ? item.examFormat.trim().slice(0, 600) : "",
      materialScope:
        typeof item.materialScope === "string" ? item.materialScope.trim().slice(0, 1000) : "",
      equipmentNotes:
        typeof item.equipmentNotes === "string" ? item.equipmentNotes.trim().slice(0, 1500) : "",
      updatedById: typeof item.updatedById === "string" ? item.updatedById : null,
      updatedByName: typeof item.updatedByName === "string" ? item.updatedByName : null,
      updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : null,
    };
  }
  return out;
}

export interface ParsedMasterExamGuideline {
  index: number;
  courseName: string;
  matchedCourseName: string | null;
  natureType: ExamNatureType;
  examFormat: string;
  materialScope: string;
  equipmentNotes: string;
  scheduleNote: string;
}

function cleanOuterWaFormatting(text: string): string {
  const trimmed = text.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith("*") && trimmed.endsWith("*") && !trimmed.slice(1, -1).includes("*")) ||
      (trimmed.startsWith("_") && trimmed.endsWith("_") && !trimmed.slice(1, -1).includes("_")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function inferExamNatureType(examFormat: string, equipmentNotes: string): ExamNatureType {
  const normalized = `${examFormat} ${equipmentNotes}`.replace(/[*_]/g, " ").toLowerCase();
  if (!normalized.trim() || /\b(menunggu info|belum ada info|tba)\b/i.test(examFormat.replace(/[*_]/g, " "))) {
    if (!/open\s*book|close\s*book|online|proyek|presentasi/i.test(normalized)) {
      return "PENDING";
    }
  }
  if (/\b(online|daring)\b/i.test(normalized)) return "ONLINE";
  if (/\b(presentasi|demo proyek)\b/i.test(normalized)) return "PRESENTATION";
  if (/(penugasan proyek|proyek akhir|artikel ilmiah|non-ujian tulis|luaran)/i.test(normalized)) {
    return "PROJECT";
  }
  if (/(close\s*book|tertutup|tidak diperbolehkan membawa catatan|tanpa catatan)/i.test(normalized)) {
    return "CLOSE_BOOK";
  }
  if (/(open\s*book|bebas catatan|cheatsheet)/i.test(normalized)) return "OPEN_BOOK";
  return "OTHER";
}

function matchCourseFromSchedule(courseName: string, availableCourses: string[]): string | null {
  if (availableCourses.length === 0) return null;
  const targetKey = normalizeExamCourseKey(courseName);
  const exact = availableCourses.find((c) => normalizeExamCourseKey(c) === targetKey);
  if (exact) return exact;

  const targetTokens = targetKey.split(" ").filter((t) => t.length >= 3);
  return (
    availableCourses.find((candidate) => {
      const candKey = normalizeExamCourseKey(candidate);
      if (candKey.includes(targetKey) || targetKey.includes(candKey)) return true;
      return targetTokens.length > 0 && targetTokens.every((tok) => candKey.includes(tok));
    }) ?? null
  );
}

export function detectRecapExamTypeFromText(rawText: string): ExamType | null {
  if (!rawText || typeof rawText !== "string") return null;
  const headerLines = rawText.replace(/\r\n/g, "\n").split("\n").slice(0, 6).join(" ");
  const hasUas = /\bUAS\b/i.test(headerLines);
  const hasUts = /\bUTS\b/i.test(headerLines);
  if (hasUas && !hasUts) return "UAS";
  if (hasUts && !hasUas) return "UTS";
  return null;
}

/**
 * Parses a pasted master WhatsApp exam guidelines message (with numbered subjects and sub-fields)
 * into structured per-course guideline entries ready for batch saving.
 */
export function parseMasterExamGuidelinesText(
  rawText: string,
  availableCourses: string[] = [],
): ParsedMasterExamGuideline[] {
  if (!rawText || typeof rawText !== "string") return [];

  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const headerRegex = /^\s*\*?\s*(\d{1,2})\.\s*(.+?)\s*\*?\s*$/;
  const sectionRegex =
    /^\s*[-•*]\s*(?:\*?\s*)?(Jadwal\s*(?:&|dan)\s*Ruang|Bentuk\s*(?:&|dan)\s*Sifat\s*Ujian|Batasan\s*Materi|Catatan\s*(?:\/|atau)?\s*Perlengkapan)\s*:?\*?\s*(.*)$/i;
  const outroRegex =
    /^\s*(\*\s*\(jika ada mata kuliah|terima kasih banyak|semoga sukses|pastikan perlengkapan)/i;

  type DraftBlock = {
    index: number;
    courseName: string;
    scheduleRaw: string[];
    formatLines: string[];
    materialLines: string[];
    notesLines: string[];
    activeField: "schedule" | "format" | "material" | "notes" | null;
  };

  const blocks: DraftBlock[] = [];
  let current: DraftBlock | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (current && outroRegex.test(trimmed)) {
      current.activeField = null;
      current = null;
      continue;
    }

    const headerMatch = line.match(headerRegex);
    if (headerMatch) {
      const idx = Number.parseInt(headerMatch[1], 10);
      const rawCourseTitle = cleanOuterWaFormatting(headerMatch[2].replace(/\*+$/g, ""));
      if (rawCourseTitle) {
        current = {
          index: idx,
          courseName: rawCourseTitle.slice(0, 120),
          scheduleRaw: [],
          formatLines: [],
          materialLines: [],
          notesLines: [],
          activeField: null,
        };
        blocks.push(current);
        continue;
      }
    }

    if (!current) continue;

    const sectionMatch = line.match(sectionRegex);
    if (sectionMatch) {
      const label = sectionMatch[1].toLowerCase();
      const firstVal = sectionMatch[2]?.trim() ?? "";

      if (label.startsWith("jadwal")) {
        current.activeField = "schedule";
        if (firstVal) current.scheduleRaw.push(firstVal);
      } else if (label.startsWith("bentuk")) {
        current.activeField = "format";
        if (firstVal) current.formatLines.push(firstVal);
      } else if (label.startsWith("batasan")) {
        current.activeField = "material";
        if (firstVal) current.materialLines.push(firstVal);
      } else if (label.startsWith("catatan")) {
        current.activeField = "notes";
        if (firstVal) current.notesLines.push(firstVal);
      }
      continue;
    }

    if (!trimmed) continue;

    if (current.activeField === "format") {
      current.formatLines.push(trimmed);
    } else if (current.activeField === "material") {
      current.materialLines.push(trimmed);
    } else if (current.activeField === "notes") {
      current.notesLines.push(trimmed);
    } else if (current.activeField === "schedule") {
      current.scheduleRaw.push(trimmed);
    }
  }

  return blocks.map((b) => {
    const examFormat = cleanOuterWaFormatting(b.formatLines.join("\n")).slice(0, 600);
    const materialScope = cleanOuterWaFormatting(b.materialLines.join("\n")).slice(0, 1000);
    const equipmentNotes = cleanOuterWaFormatting(b.notesLines.join("\n")).slice(0, 1500);

    const joinedSchedule = b.scheduleRaw.join(" ");
    const scheduleExtraMatch = joinedSchedule.match(/\*\(([^)]+)\)\*/);
    const scheduleNote = scheduleExtraMatch ? scheduleExtraMatch[1].trim() : "";

    const matchedCourseName = matchCourseFromSchedule(b.courseName, availableCourses);
    const natureType = inferExamNatureType(examFormat, equipmentNotes);

    return {
      index: b.index,
      courseName: b.courseName,
      matchedCourseName,
      natureType,
      examFormat,
      materialScope,
      equipmentNotes,
      scheduleNote,
    };
  });
}
