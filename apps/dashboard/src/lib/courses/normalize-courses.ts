import type { Kelas, Prodi } from "@prisma/client";
import { canonicalCourseKey, cleanCourseName, formatCourseCode, generateCourseCode } from "../course-code";

export interface CourseScheduleItem {
  day: number;
  startTime: string;
  endTime: string;
  room: string | null;
  lecturer: string | null;
}

export interface DbCourseInput {
  id: string;
  code: string;
  name: string;
  prodi: Prodi;
  kelas: Kelas | null;
  pjMatkulId: string | null;
  schedules: CourseScheduleItem[];
  _count?: {
    tasks: number;
    vaults: number;
    discussions: number;
  };
}

export interface ActiveScheduleInput extends CourseScheduleItem {
  courseId: string | null;
  courseName: string;
}

export interface CombinedCourseOutput {
  id: string;
  code: string;
  name: string;
  prodi: Prodi;
  kelas: Kelas | null;
  pjMatkulId: string | null;
  schedules: CourseScheduleItem[];
}

function isTruncatedName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.endsWith("...") || trimmed.endsWith("…");
}

function scoreDbCourse(course: DbCourseInput, targetKelas: Kelas | null): number {
  const linkedCount = (course._count?.tasks ?? 0) + (course._count?.vaults ?? 0) + (course._count?.discussions ?? 0);
  let score = 0;
  if (linkedCount > 0) score += 1000 + Math.min(linkedCount, 900);
  if (!isTruncatedName(course.name)) score += 100;
  if (targetKelas && course.kelas === targetKelas) score += 10;
  score += Math.min(course.schedules.length, 9);
  return score;
}

function mergeScheduleSlots(target: CourseScheduleItem[], incoming: CourseScheduleItem[]): void {
  for (const sched of incoming) {
    const exists = target.some((s) => s.day === sched.day && s.startTime === sched.startTime && s.endTime === sched.endTime);
    if (!exists) {
      target.push({
        day: sched.day,
        startTime: sched.startTime,
        endTime: sched.endTime,
        room: sched.room,
        lecturer: sched.lecturer,
      });
    }
  }
}

/**
 * Merges DB courses and active weekly schedules while canonicalizing truncated Google Sheets names
 * (e.g. "Statistika & Proba..." -> "Statistika & Probabilitas") so duplicate entries never appear.
 */
export function combineAndDeduplicateCourses({
  dbCourses,
  activeSchedules,
  targetProdi,
  targetKelas,
}: {
  dbCourses: DbCourseInput[];
  activeSchedules: ActiveScheduleInput[];
  targetProdi: Prodi;
  targetKelas: Kelas | null;
}): CombinedCourseOutput[] {
  const byCanonicalKey = new Map<string, { item: CombinedCourseOutput; score: number }>();

  for (const course of dbCourses) {
    const displayName = cleanCourseName(course.name);
    const key = canonicalCourseKey(displayName);
    if (!key) continue;

    const score = scoreDbCourse(course, targetKelas);
    const displayCode = formatCourseCode(course.code, displayName);
    const existing = byCanonicalKey.get(key);

    if (!existing) {
      const schedulesCopy: CourseScheduleItem[] = [];
      mergeScheduleSlots(schedulesCopy, course.schedules);
      byCanonicalKey.set(key, {
        score,
        item: {
          id: course.id,
          code: displayCode,
          name: displayName,
          prodi: course.prodi,
          kelas: course.kelas,
          pjMatkulId: course.pjMatkulId,
          schedules: schedulesCopy,
        },
      });
      continue;
    }

    if (score > existing.score) {
      const mergedSchedules: CourseScheduleItem[] = [];
      mergeScheduleSlots(mergedSchedules, course.schedules);
      mergeScheduleSlots(mergedSchedules, existing.item.schedules);
      byCanonicalKey.set(key, {
        score,
        item: {
          id: course.id,
          code: displayCode,
          name: displayName,
          prodi: course.prodi,
          kelas: course.kelas,
          pjMatkulId: course.pjMatkulId,
          schedules: mergedSchedules,
        },
      });
    } else {
      mergeScheduleSlots(existing.item.schedules, course.schedules);
    }
  }

  for (const schedule of activeSchedules) {
    const displayName = cleanCourseName(schedule.courseName);
    const key = canonicalCourseKey(displayName);
    if (!key) continue;

    const existing = byCanonicalKey.get(key);
    const slot: CourseScheduleItem = {
      day: schedule.day,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      room: schedule.room,
      lecturer: schedule.lecturer,
    };

    if (existing) {
      mergeScheduleSlots(existing.item.schedules, [slot]);
    } else {
      byCanonicalKey.set(key, {
        score: -1,
        item: {
          id: schedule.courseId ?? `sched-${encodeURIComponent(displayName)}`,
          code: generateCourseCode(displayName),
          name: displayName,
          prodi: targetProdi,
          kelas: targetKelas,
          pjMatkulId: null,
          schedules: [slot],
        },
      });
    }
  }

  return Array.from(byCanonicalKey.values())
    .map((entry) => entry.item)
    .sort((a, b) => {
      const codeCmp = a.code.localeCompare(b.code);
      if (codeCmp !== 0) return codeCmp;
      return a.name.localeCompare(b.name);
    });
}
