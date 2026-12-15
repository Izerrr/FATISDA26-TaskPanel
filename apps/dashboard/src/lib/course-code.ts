export const CLEAN_COURSE_NAMES: Record<string, string> = {
  "Statistika & Proba...": "Statistika & Probabilitas",
  "Pemrograman Berori...": "Pemrograman Berorientasi Objek",
  "Desain & Analisis ...": "Desain & Analisis Algoritma",
  "Interaksi Manusia ...": "Interaksi Manusia dan Komputer",
  "Pengolahan Citra D...": "Pengolahan Citra Digital",
  "Pengolahan Sinyal ...": "Pengolahan Sinyal Digital",
  "Kapita Selekta Ilm...": "Kapita Selekta Ilmu Komputer",
  "Kecerdasan Komputa...": "Kecerdasan Komputasional",
  "Wireless & Mobile ...": "Wireless & Mobile Computing",
  "Sistem Manajemen B...": "Sistem Manajemen Basis Data",
  "Rekayasa Sistem In...": "Rekayasa Sistem Informasi",
};

const EXTRA_COURSE_ALIASES: Record<string, string> = {
  sisdig: "Sistem Digital",
};

const NORMALIZED_COURSE_ALIASES = new Map<string, string>([
  ...Object.entries(CLEAN_COURSE_NAMES).map(([raw, canonical]) => [raw.trim().toLowerCase().replace(/\s+/g, " "), canonical] as const),
  ...Object.entries(EXTRA_COURSE_ALIASES).map(([raw, canonical]) => [raw.trim().toLowerCase().replace(/\s+/g, " "), canonical] as const),
]);

const CANONICAL_FULL_COURSE_NAMES = Array.from(new Set(Object.values(CLEAN_COURSE_NAMES)));

/**
 * Expands truncated spreadsheet course names (e.g. "Statistika & Proba...") and short aliases
 * into a single canonical display name so schedule syncs and course lists do not duplicate entries.
 */
export function cleanCourseName(rawName: string): string {
  const collapsed = rawName.trim().replace(/\s+/g, " ");
  if (!collapsed) return "";

  const lower = collapsed.toLowerCase();
  const direct = NORMALIZED_COURSE_ALIASES.get(lower);
  if (direct) return direct;

  if (lower.endsWith("...") || lower.endsWith("…")) {
    const prefix = lower.replace(/(?:\.\.\.|…)+$/, "").trim();
    if (prefix.length >= 10) {
      const prefixMatches = CANONICAL_FULL_COURSE_NAMES.filter((candidate) => candidate.toLowerCase().startsWith(prefix));
      if (prefixMatches.length === 1) {
        return prefixMatches[0];
      }
    }
  }

  return collapsed;
}

export function canonicalCourseKey(name: string): string {
  return cleanCourseName(name).toLowerCase().trim().replace(/\s+/g, " ");
}

interface CourseCodeRule {
  test: (normalized: string) => boolean;
  code: string;
}

const CURATED_COURSE_RULES: CourseCodeRule[] = [
  { test: (n) => n.includes("statistika") && n.includes("probabilitas"), code: "STAT" },
  { test: (n) => /\bstatistika\b/.test(n), code: "STAT" },
  { test: (n) => /\bfisika\b/.test(n), code: "FIS" },
  { test: (n) => /\bkalkulus\b/.test(n) && /\b(iii|3)\b/.test(n), code: "KALK3" },
  { test: (n) => /\bkalkulus\b/.test(n) && /\b(ii|2)\b/.test(n), code: "KALK2" },
  { test: (n) => /\bkalkulus\b/.test(n) && /\b(i|1)\b/.test(n), code: "KALK1" },
  { test: (n) => /\bkalkulus\b/.test(n), code: "KALK" },
  { test: (n) => n.includes("bahasa indonesia"), code: "BINDO" },
  { test: (n) => n.includes("bahasa inggris") || /\benglish\b/.test(n), code: "BING" },
  { test: (n) => n.includes("konsep pemrograman"), code: "KONPRO" },
  { test: (n) => n.includes("algoritma") && n.includes("pemrograman"), code: "ALPRO" },
  { test: (n) => n.includes("struktur data"), code: "STRUKDAT" },
  { test: (n) => n.includes("matematika diskrit"), code: "MATDIS" },
  { test: (n) => n.includes("sistem digital"), code: "SISDIG" },
  { test: (n) => n.includes("basis data") || n.includes("database"), code: "BASDAT" },
  { test: (n) => n.includes("sistem operasi") || n.includes("operating system"), code: "SISOP" },
  { test: (n) => n.includes("jaringan komputer"), code: "JARKOM" },
  { test: (n) => n.includes("pemrograman berorientasi objek") || /\bpbo\b/.test(n), code: "PBO" },
  { test: (n) => n.includes("rekayasa perangkat lunak"), code: "RPL" },
  { test: (n) => n.includes("interaksi manusia"), code: "IMK" },
  { test: (n) => n.includes("pemrograman web"), code: "PWEB" },
  { test: (n) => n.includes("pengantar teknologi informasi"), code: "PTI" },
  { test: (n) => n.includes("aljabar linear"), code: "ALIN" },
  { test: (n) => n.includes("metode numerik"), code: "METNUM" },
  { test: (n) => n.includes("kecerdasan buatan"), code: "AI" },
  { test: (n) => n.includes("pembelajaran mesin") || n.includes("machine learning"), code: "ML" },
  { test: (n) => n.includes("penambangan data") || n.includes("data mining"), code: "DATMIN" },
  { test: (n) => n.includes("agama islam"), code: "PAI" },
  { test: (n) => n.includes("agama kristen"), code: "PAKR" },
  { test: (n) => n.includes("agama katolik") || n.includes("agama katholik"), code: "PAKT" },
  { test: (n) => n.includes("agama hindu"), code: "PAH" },
  { test: (n) => n.includes("agama budha") || n.includes("agama buddha"), code: "PAB" },
  { test: (n) => n.includes("agama konghucu") || n.includes("agama khonghucu"), code: "PAKH" },
  { test: (n) => n.includes("pancasila"), code: "PANC" },
  { test: (n) => n.includes("kewarganegaraan"), code: "PKN" },
  { test: (n) => n.includes("kewirausahaan"), code: "KWU" },
  { test: (n) => n.includes("etika profesi"), code: "ETIKA" },
  { test: (n) => n.includes("olahraga") || n.includes("kebugaran"), code: "OR" },
];

const STOP_WORDS = new Set(["dan", "untuk", "pada", "dalam", "yang", "di", "ke", "dari", "serta", "pengantar", "dasar", "ilmu"]);

const ROMAN_SUFFIX: Record<string, string> = {
  i: "1",
  ii: "2",
  iii: "3",
  iv: "4",
};

function findCuratedCode(courseName: string): string | null {
  const normalized = courseName.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;
  for (const rule of CURATED_COURSE_RULES) {
    if (rule.test(normalized)) {
      return rule.code;
    }
  }
  return null;
}

/**
 * Produces a readable Indonesian-campus abbreviation for any course name.
 */
export function generateCourseCode(courseName: string): string {
  const curated = findCuratedCode(courseName);
  if (curated) return curated;

  const cleanedTokens = courseName
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);

  if (cleanedTokens.length === 0) return "MK";

  let numSuffix = "";
  const lastLower = cleanedTokens[cleanedTokens.length - 1].toLowerCase();
  if (ROMAN_SUFFIX[lastLower]) {
    numSuffix = ROMAN_SUFFIX[lastLower];
    cleanedTokens.pop();
  } else if (/^\d{1,2}$/.test(lastLower)) {
    numSuffix = lastLower;
    cleanedTokens.pop();
  }

  const meaningful = cleanedTokens.filter((w) => !STOP_WORDS.has(w.toLowerCase()));
  const baseWords = meaningful.length > 0 ? meaningful : cleanedTokens;

  if (baseWords.length === 0) return `MK${numSuffix}`;

  if (baseWords.length === 1) {
    const word = baseWords[0].toUpperCase();
    const len = word.length <= 4 ? word.length : 3;
    return `${word.slice(0, len)}${numSuffix}`.slice(0, 8);
  }

  if (baseWords.length === 2) {
    const first = baseWords[0].slice(0, 3).toUpperCase();
    const second = baseWords[1].slice(0, 3).toUpperCase();
    return `${first}${second}${numSuffix}`.slice(0, 8);
  }

  const initials = baseWords.map((w) => w[0].toUpperCase()).join("");
  return `${initials}${numSuffix}`.slice(0, 8) || "MK";
}

const OFFICIAL_UNIVERSITY_CODE_RE = /^[A-Z]{2,5}\d{2,4}[A-Z]?$/;
const AWKWARD_AUTO_CODES = new Set(["MK", "FISI", "KI", "BI", "SP", "KP"]);

/**
 * Normalizes a course code for UI display without touching official SIAKAD codes (e.g. IF201, INF101).
 * Upgrades legacy awkward auto-generated abbreviations ("FISI", "MK", "KI", "BI") when courseName is known.
 */
export function formatCourseCode(code: string | null | undefined, courseName?: string | null): string {
  const trimmedCode = code?.trim() ?? "";

  if (trimmedCode && OFFICIAL_UNIVERSITY_CODE_RE.test(trimmedCode.toUpperCase())) {
    return trimmedCode.toUpperCase();
  }

  if (courseName && courseName.trim().length > 0) {
    const curated = findCuratedCode(courseName);
    if (curated) {
      return curated;
    }

    if (!trimmedCode || AWKWARD_AUTO_CODES.has(trimmedCode.toUpperCase()) || /^MK\d*$/i.test(trimmedCode)) {
      return generateCourseCode(courseName);
    }
  }

  return trimmedCode || (courseName ? generateCourseCode(courseName) : "MK");
}
