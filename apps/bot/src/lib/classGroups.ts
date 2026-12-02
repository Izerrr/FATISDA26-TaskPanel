import { Kelas, Prodi } from "../types.js";
import { prisma } from "./prisma.js";

export interface ClassGroupSource {
  prodi: Prodi;
  kelas: Kelas;
  semester: number;
  spreadsheetId: string;
  gid: string;
  label: string;
}

export interface GroupMember {
  nim: string;
  name: string;
  role: "Ketua" | "Anggota";
}

export interface ClassTeam {
  name: string;
  topic: string | null;
  link: string | null;
  members: GroupMember[];
  totalSlots: number;
  emptySlots: number;
}

export interface ParsedGroupTab {
  gid: string;
  name: string;
  kind: "groups" | "directory";
  sharedLink: string | null;
  teams: ClassTeam[];
}

export interface StudentTeamAssignment {
  tabName: string;
  teamName: string;
  role: "Ketua" | "Anggota";
  topic: string | null;
  link: string | null;
  memberCount: number;
}

const DEFAULT_CLASS_GROUP_SOURCES: ClassGroupSource[] = [
  {
    prodi: "INFORMATIKA",
    kelas: "B",
    semester: 1,
    spreadsheetId: "1oQt6d9MvtLfzExhRikWJWpf9K4sKeKY5IzUlP1sMZ2Y",
    gid: "1897715766",
    label: "Class B Infor'26 - Teams",
  },
];

export async function getClassGroupSource(
  prodi: Prodi,
  kelas: Kelas,
  semester: number,
): Promise<ClassGroupSource | null> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: "class_group_sources" } });
    if (row?.value) {
      const parsed = JSON.parse(row.value) as ClassGroupSource[];
      if (Array.isArray(parsed)) {
        const hit = parsed.find((s) => s.prodi === prodi && s.kelas === kelas && s.semester === semester && s.spreadsheetId?.trim());
        if (hit) return hit;
      }
    }
  } catch {
    // Fallback below
  }
  return DEFAULT_CLASS_GROUP_SOURCES.find((s) => s.prodi === prodi && s.kelas === kelas && s.semester === semester) ?? null;
}

function parseCsvLines(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const text = csv.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

function extractTabsFromHtml(html: string): Array<{ gid: string; name: string }> {
  const tabs: Array<{ index: number; gid: string; name: string }> = [];
  const seen = new Set<string>();
  const p1 = /\[21350203,"\[(\d+),0,\\"(\d+)\\",\[\{\\"1\\":\[\[0,0,\\"([^\\"]+)\\"/g;
  let m: RegExpExecArray | null;
  while ((m = p1.exec(html)) !== null) {
    if (!seen.has(m[2])) {
      seen.add(m[2]);
      tabs.push({ index: parseInt(m[1], 10), gid: m[2], name: m[3] });
    }
  }
  if (tabs.length === 0) {
    const p2 = /\[(\d+),0,"(\d+)",\[\{"1":\[\[0,0,"([^"]+)"\]/g;
    while ((m = p2.exec(html)) !== null) {
      if (!seen.has(m[2])) {
        seen.add(m[2]);
        tabs.push({ index: parseInt(m[1], 10), gid: m[2], name: m[3] });
      }
    }
  }
  tabs.sort((a, b) => a.index - b.index);
  return tabs.map(({ gid, name }) => ({ gid, name }));
}

function normalizeName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const upper = (trimmed.match(/[A-Z]/g) || []).length;
  const lower = (trimmed.match(/[a-z]/g) || []).length;
  if (lower > upper) return trimmed;
  return trimmed
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export function parseGroupCsvTab(tabName: string, gid: string, csv: string): ParsedGroupTab {
  const rows = parseCsvLines(csv);
  if (rows.length === 0) return { gid, name: tabName, kind: "groups", sharedLink: null, teams: [] };

  const headers = rows[0].map((h) => h.trim());
  const dataRows = rows.slice(1);

  const colGroup = headers.findIndex((h) => /kelompok|group|team|tim\b/i.test(h));
  const colRole = headers.findIndex((h) => /peran|role|jabatan|posisi/i.test(h));
  const colUrlHeader = headers.findIndex((h) => /^https?:\/\//i.test(h));
  const sharedLink = colUrlHeader !== -1 ? headers[colUrlHeader] : null;
  let colTopic = headers.findIndex((h) => /topik|judul|materi|proyek|project|tema/i.test(h));
  if (colTopic === -1 && colUrlHeader !== -1) colTopic = colUrlHeader;
  const colLink = headers.findIndex((h, idx) => idx !== colUrlHeader && /link|url|drive|repo|pengumpulan/i.test(h));

  let colNim = headers.findIndex((h) => /\bnim\b|nomor\s*induk/i.test(h));
  let colName = headers.findIndex((h) => /nama|mahasiswa|anggota/i.test(h));
  if (colNim !== -1 && colName !== -1 && dataRows.length > 0) {
    const sample = dataRows.find((r) => r[colNim]?.trim() || r[colName]?.trim());
    if (sample && /^[A-Z]{0,2}\d{6,18}$/i.test(sample[colName] ?? "") && !/^[A-Z]{0,2}\d{6,18}$/i.test(sample[colNim] ?? "")) {
      [colNim, colName] = [colName, colNim];
    }
  }

  if (colGroup === -1 && (/full\s*list|daftar|mahasiswa|anggota\s*kelas/i.test(tabName) || (colNim !== -1 && colName !== -1))) {
    return { gid, name: tabName, kind: "directory", sharedLink, teams: [] };
  }

  const teamsMap = new Map<string, ClassTeam>();
  for (const r of dataRows) {
    const rawGroup = colGroup !== -1 ? (r[colGroup] ?? "").trim() : "";
    if (!rawGroup) continue;
    const rawNim = colNim !== -1 ? (r[colNim] ?? "").trim() : "";
    const rawName = colName !== -1 ? (r[colName] ?? "").trim() : "";
    const rawRole = colRole !== -1 ? (r[colRole] ?? "").trim() : "";
    const rawTopic = colTopic !== -1 ? (r[colTopic] ?? "").trim() : "";
    const rawLink = colLink !== -1 ? (r[colLink] ?? "").trim() : "";

    let team = teamsMap.get(rawGroup);
    if (!team) {
      team = {
        name: rawGroup,
        topic: rawTopic && !/^https?:\/\//i.test(rawTopic) ? rawTopic : null,
        link: /^https?:\/\//i.test(rawLink) ? rawLink : /^https?:\/\//i.test(rawTopic) ? rawTopic : sharedLink,
        members: [],
        totalSlots: 0,
        emptySlots: 0,
      };
      teamsMap.set(rawGroup, team);
    }
    team.totalSlots++;
    if (rawName || rawNim) {
      team.members.push({
        nim: rawNim,
        name: normalizeName(rawName),
        role: /ketua|leader|koordinator/i.test(rawRole) ? "Ketua" : "Anggota",
      });
    } else {
      team.emptySlots++;
    }
  }

  return { gid, name: tabName, kind: "groups", sharedLink, teams: Array.from(teamsMap.values()) };
}

export async function fetchClassGroupTabs(source: ClassGroupSource): Promise<ParsedGroupTab[]> {
  let tabsMeta: Array<{ gid: string; name: string }> = [];
  try {
    const editRes = await fetch(`https://docs.google.com/spreadsheets/d/${source.spreadsheetId}/edit`, {
      signal: AbortSignal.timeout(6000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; FATISDA26TaskPanel/4.0)" },
    });
    if (editRes.ok) {
      tabsMeta = extractTabsFromHtml(await editRes.text());
    }
  } catch {
    // Fallback below
  }

  if (tabsMeta.length === 0) {
    tabsMeta = [{ gid: source.gid || "0", name: source.label || "Kelompok Kelas" }];
  }

  const parsed = await Promise.all(
    tabsMeta.slice(0, 12).map(async (meta) => {
      try {
        const res = await fetch(
          `https://docs.google.com/spreadsheets/d/${source.spreadsheetId}/export?format=csv&gid=${encodeURIComponent(meta.gid)}`,
          { signal: AbortSignal.timeout(6000) },
        );
        if (!res.ok) return null;
        return parseGroupCsvTab(meta.name, meta.gid, await res.text());
      } catch {
        return null;
      }
    }),
  );

  return parsed.filter((t): t is ParsedGroupTab => t !== null && t.kind === "groups" && t.teams.length > 0);
}

export function findStudentTeams(
  tabs: ParsedGroupTab[],
  nim?: string | null,
  nameOrUsername?: string | null,
): StudentTeamAssignment[] {
  const cleanNim = (nim ?? "").trim().toLowerCase();
  const cleanName = (nameOrUsername ?? "").trim().toLowerCase();
  if (!cleanNim && !cleanName) return [];

  const tokens = cleanName.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((t) => t.length >= 3);
  const out: StudentTeamAssignment[] = [];

  for (const tab of tabs) {
    for (const team of tab.teams) {
      const hit = team.members.find((m) => {
        if (cleanNim && m.nim.toLowerCase() === cleanNim) return true;
        if (!cleanName) return false;
        const mn = m.name.toLowerCase();
        return mn === cleanName || (cleanName.length >= 4 && mn.includes(cleanName)) || (tokens.length >= 2 && tokens.every((t) => mn.includes(t)));
      });
      if (hit) {
        out.push({
          tabName: tab.name,
          teamName: team.name,
          role: hit.role,
          topic: team.topic,
          link: team.link,
          memberCount: team.members.length,
        });
        break;
      }
    }
  }
  return out;
}
