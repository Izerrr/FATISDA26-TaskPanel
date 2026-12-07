import type { Schedule } from "@/types";
import { getWibParts, wibDate, type WibParts } from "./datetime";

const DAY_MAP: Record<number, string> = {
  1: "MO",
  2: "TU",
  3: "WE",
  4: "TH",
  5: "FR",
  6: "SA",
  7: "SU",
};

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * "07:30" pada tanggal WIB tertentu -> "YYYYMMDDTHHMMSS" (floating, dipasangkan dengan TZID=Asia/Jakarta)
 */
function formatWibLocalStamp(date: WibParts, timeStr: string): string {
  const [hours, minutes] = timeStr.split(/[:.]/).map((v) => parseInt(v, 10) || 0);
  return `${date.year}${pad(date.month)}${pad(date.day)}T${pad(hours)}${pad(minutes)}00`;
}

/**
 * Date -> "YYYYMMDDTHHMMSSZ" (UTC, untuk DTSTAMP / UNTIL)
 */
function formatUtcStamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function escapeIcsValue(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function monthsFromNow(months: number): Date {
  const nowParts = getWibParts();
  return wibDate(nowParts.year, nowParts.month + months, nowParts.day, 23, 59);
}

/**
 * Tanggal (WIB) untuk hari tertentu di minggu ini (1 = Senin, ..., 7 = Minggu)
 */
function getNearestDateForDay(targetDay: number): WibParts {
  const now = getWibParts();
  return getWibParts(wibDate(now.year, now.month, now.day + (targetDay - now.weekday)));
}

/**
 * Generate berkas .ics (iCalendar RFC 5545) untuk kumpulan jadwal perkuliahan
 */
export function generateICS(
  schedules: Schedule[],
  options?: {
    alarmMinutes?: number;
    semesterUntilMonths?: number;
  },
): string {
  const alarmMinutes = options?.alarmMinutes ?? 15;
  const nowStr = formatUtcStamp(new Date());

  // Batas akhir semester aktif (kurang lebih 5 bulan ke depan)
  const untilStr = formatUtcStamp(monthsFromNow(options?.semesterUntilMonths ?? 5));

  const events = schedules.map((schedule) => {
    const courseName = schedule.course?.name || schedule.courseName || "Kuliah";
    const courseCode = schedule.course?.code ? `[${schedule.course.code}] ` : "";
    const summary = `${courseCode}${courseName}`;

    const baseDate = getNearestDateForDay(schedule.day);
    const startICS = formatWibLocalStamp(baseDate, schedule.startTime);
    const endICS = formatWibLocalStamp(baseDate, schedule.endTime);

    const descriptionText = [schedule.lecturer ? `Dosen: ${schedule.lecturer}` : "", schedule.room ? `Ruang: ${schedule.room}` : "", `Kelas: ${schedule.kelas} (${schedule.prodi})`, `Sync by TaskPanel FTSDUAENAM`].filter(Boolean).join("\n");

    const location = schedule.room?.trim() || "Kampus FTSDUAENAM UNS";
    const dayCode = DAY_MAP[schedule.day] || "MO";

    return [
      "BEGIN:VEVENT",
      `UID:ftsd26-schedule-${schedule.id}@ftsduaenam.web.id`,
      `DTSTAMP:${nowStr}`,
      `DTSTART;TZID=Asia/Jakarta:${startICS}`,
      `DTEND;TZID=Asia/Jakarta:${endICS}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${dayCode};UNTIL=${untilStr}`,
      `SUMMARY:${escapeIcsValue(summary)}`,
      `DESCRIPTION:${escapeIcsValue(descriptionText)}`,
      `LOCATION:${escapeIcsValue(location)}`,
      "STATUS:CONFIRMED",
      "BEGIN:VALARM",
      `TRIGGER:-PT${alarmMinutes}M`,
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsValue(`Pengingat Kuliah ${summary}`)}`,
      "END:VALARM",
      "END:VEVENT",
    ].join("\r\n");
  });

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FTSDUAENAM//TaskPanel Calendar//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Jadwal Kuliah FTSDUAENAM",
    "X-WR-TIMEZONE:Asia/Jakarta",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Jakarta",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0700",
    "TZOFFSETTO:+0700",
    "TZNAME:WIB",
    "END:STANDARD",
    "END:VTIMEZONE",
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");
}

/**
 * Generate URL langsung untuk Google Calendar Event (1 mata kuliah berulang)
 */
export function getGoogleCalendarUrl(schedule: Schedule): string {
  const courseName = schedule.course?.name || schedule.courseName || "Kuliah";
  const courseCode = schedule.course?.code ? `[${schedule.course.code}] ` : "";
  const title = `${courseCode}${courseName}`;

  const baseDate = getNearestDateForDay(schedule.day);
  const startStr = formatWibLocalStamp(baseDate, schedule.startTime);
  const endStr = formatWibLocalStamp(baseDate, schedule.endTime);

  const untilStr = formatUtcStamp(monthsFromNow(5));

  const details = [
    schedule.lecturer ? `Dosen: ${schedule.lecturer}` : "",
    schedule.room ? `Ruangan: ${schedule.room}` : "",
    `Kelas: ${schedule.kelas} - ${schedule.prodi}`,
    `Sinkronisasi otomatis oleh FTSDUAENAM TaskPanel (https://taskpanel.ftsduaenam.web.id)`,
  ]
    .filter(Boolean)
    .join("\n");

  const location = schedule.room || "Kampus FTSDUAENAM UNS";
  const dayCode = DAY_MAP[schedule.day] || "MO";

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${startStr}/${endStr}`,
    ctz: "Asia/Jakarta",
    details,
    location,
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${dayCode};UNTIL=${untilStr}`,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Trigger download file di browser
 */
export function downloadFile(content: string, filename: string, mimeType = "text/calendar;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
