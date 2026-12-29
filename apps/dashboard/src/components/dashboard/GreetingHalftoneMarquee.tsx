"use client";

import { useMemo } from "react";
import type { Task, User } from "@/types";
import { formatCourseCode } from "@/lib/course-code";

const PIXEL_FONT: Record<string, readonly string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["111", "010", "010", "010", "010", "010", "111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  ":": ["0", "0", "1", "0", "1", "0", "0"],
  ".": ["0", "0", "0", "0", "0", "0", "1"],
  "-": ["000", "000", "000", "111", "000", "000", "000"],
  "%": ["11001", "11010", "00100", "00100", "01011", "10011", "00000"],
  "·": ["0", "0", "0", "1", "0", "0", "0"],
  " ": ["00", "00", "00", "00", "00", "00", "00"],
};

const CELL_SIZE = 4.6;
const CELL_STEP = 6;
const MARQUEE_HEIGHT = 7 * CELL_STEP;

const MONTH_SHORT = ["JAN", "FEB", "MAR", "APR", "MEI", "JUN", "JUL", "AGU", "SEP", "OKT", "NOV", "DES"];

function sanitizeAsciiLabel(raw: string, maxLen: number): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9 ./:%-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function buildPixelTextPath(text: string): { pathD: string; width: number } {
  const parts: string[] = [];
  let col = 0;

  for (const ch of text) {
    const glyph = PIXEL_FONT[ch] ?? PIXEL_FONT[" "];
    const glyphWidth = glyph[0].length;
    for (let r = 0; r < glyph.length; r++) {
      const row = glyph[r];
      for (let c = 0; c < row.length; c++) {
        if (row[c] === "1") {
          const x = (col + c) * CELL_STEP;
          const y = r * CELL_STEP;
          parts.push(`M${x},${y}h${CELL_SIZE}v${CELL_SIZE}h-${CELL_SIZE}z`);
        }
      }
    }
    col += glyphWidth + 1;
  }

  return {
    pathD: parts.join(""),
    width: Math.max(120, col * CELL_STEP),
  };
}

function formatWibShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const day = wib.getUTCDate();
  const mon = MONTH_SHORT[wib.getUTCMonth()] ?? "";
  return `${day} ${mon}`;
}

export function buildGreetingMarqueeMessage(user: User | null | undefined, tasks: Task[]): string {
  const rawName = (user?.name || user?.username || "MAHASISWA").trim().split(/\s+/)[0] || "MAHASISWA";
  const firstName = sanitizeAsciiLabel(rawName, 14) || "MAHASISWA";

  const prodiShort =
    user?.prodi === "SAINS_DATA" ? "SD" : user?.prodi === "INFORMATIKA_PSDKU_KEBUMEN" ? "PSDKU" : "IF";
  const classTag = user?.kelas ? `${prodiShort}-${user.kelas}` : prodiShort;
  const smtTag = `SMT ${user?.semester ?? 1}`;

  const totalCount = tasks.length;
  const doneCount = tasks.filter((t) => t.status === "DONE").length;
  const progressTag = totalCount > 0 ? `${doneCount}/${totalCount} DONE` : "0 TASKS";

  const nowMs = Date.now();
  const nextTask = tasks
    .filter((t) => t.status !== "DONE" && t.dueDate)
    .map((t) => ({ task: t, ms: new Date(t.dueDate as string).getTime() }))
    .filter((x) => !Number.isNaN(x.ms) && x.ms >= nowMs - 24 * 60 * 60 * 1000)
    .sort((a, b) => a.ms - b.ms)[0]?.task;

  let nextTag = "ALL CLEAR";
  if (nextTask && nextTask.dueDate) {
    const labelRaw = nextTask.course
      ? formatCourseCode(nextTask.course.code, nextTask.course.name)
      : nextTask.title;
    const label = sanitizeAsciiLabel(labelRaw, 12) || "TUGAS";
    const dateStr = formatWibShortDate(nextTask.dueDate);
    nextTag = dateStr ? `NEXT: ${label} ${dateStr}` : `NEXT: ${label}`;
  }

  return `HI ${firstName} · ${classTag} · ${smtTag} · ${progressTag} · ${nextTag} · FTSDUAENAM · `;
}

interface GreetingHalftoneMarqueeProps {
  user: User | null | undefined;
  tasks: Task[];
}

/**
 * Pure CSS + SVG dual-tone cobalt Bayer halftone background with a seamless
 * personalized dot-matrix pixel marquee easter egg (0 JS timers, 0 re-renders).
 */
export function GreetingHalftoneMarquee({ user, tasks }: GreetingHalftoneMarqueeProps) {
  const { pathD, width } = useMemo(() => {
    const message = buildGreetingMarqueeMessage(user, tasks);
    return buildPixelTextPath(message);
  }, [user, tasks]);

  // Expressive smooth reading pace (~34 px/s) matching the GIF preview
  const durationSec = Math.max(18, Math.min(40, Math.round(width / 34)));

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* 1. Living Moving Dual-tone Cobalt Bayer Halftone Matrix (drifts + shimmers smoothly) */}
      <div className="greeting-halftone-layer absolute inset-0 overflow-hidden">
        <svg
          className="greeting-halftone-drift absolute left-0 top-0 h-full w-[calc(100%+48px)]"
          width="100%"
          height="100%"
          preserveAspectRatio="none"
        >
          <defs>
            <pattern id="gr-bayer-tile" width="24" height="24" patternUnits="userSpaceOnUse">
              {/* Dark blue base pixel checkerboard */}
              <rect x="0" y="0" width="5" height="5" rx="1" className="gr-pix-dark" />
              <rect x="12" y="0" width="5" height="5" rx="1" className="gr-pix-dark" />
              <rect x="6" y="6" width="5" height="5" rx="1" className="gr-pix-dark" />
              <rect x="18" y="6" width="5" height="5" rx="1" className="gr-pix-dark" />
              <rect x="0" y="12" width="5" height="5" rx="1" className="gr-pix-dark" />
              <rect x="12" y="12" width="5" height="5" rx="1" className="gr-pix-dark" />
              <rect x="6" y="18" width="5" height="5" rx="1" className="gr-pix-dark" />
              <rect x="18" y="18" width="5" height="5" rx="1" className="gr-pix-dark" />
              {/* Shimmering light blue accent pixels alternating inside the Bayer grid */}
              <rect x="6" y="0" width="5" height="5" rx="1" className="gr-pix-light" />
              <rect x="18" y="0" width="5" height="5" rx="1" className="gr-pix-light" style={{ animationDelay: "-1.2s" }} />
              <rect x="0" y="6" width="5" height="5" rx="1" className="gr-pix-light" style={{ animationDelay: "-2.4s" }} />
              <rect x="12" y="6" width="5" height="5" rx="1" className="gr-pix-light" style={{ animationDelay: "-0.6s" }} />
              <rect x="6" y="12" width="5" height="5" rx="1" className="gr-pix-light" style={{ animationDelay: "-1.8s" }} />
              <rect x="18" y="12" width="5" height="5" rx="1" className="gr-pix-light" style={{ animationDelay: "-3s" }} />
              <rect x="0" y="18" width="5" height="5" rx="1" className="gr-pix-light" style={{ animationDelay: "-0.9s" }} />
              <rect x="12" y="18" width="5" height="5" rx="1" className="gr-pix-light" style={{ animationDelay: "-2.1s" }} />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#gr-bayer-tile)" />
        </svg>
      </div>

      {/* 2. Seamless Personalized Pixel Marquee Easter Egg (single GPU-composited track) */}
      <div className="greeting-marquee-mask absolute inset-0 flex items-center overflow-hidden">
        <div
          className="greeting-marquee-track flex shrink-0 items-center"
          style={{ animationDuration: `${durationSec}s` }}
        >
          <svg
            width={width}
            height={MARQUEE_HEIGHT}
            viewBox={`0 0 ${width} ${MARQUEE_HEIGHT}`}
            className="gr-marquee-svg shrink-0"
            shapeRendering="crispEdges"
          >
            <path d={pathD} />
          </svg>
          <svg
            width={width}
            height={MARQUEE_HEIGHT}
            viewBox={`0 0 ${width} ${MARQUEE_HEIGHT}`}
            className="gr-marquee-svg shrink-0"
            shapeRendering="crispEdges"
          >
            <path d={pathD} />
          </svg>
        </div>
      </div>

      {/* 3. Interactive desktop pointer spotlight (zero React re-renders) */}
      <div className="greeting-spotlight pointer-events-none absolute inset-0" />
    </div>
  );
}
