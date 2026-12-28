export const VALID_SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export interface AcademicSemesterSetting {
  activeSemester: number;
  periodLabel: string;
}

export const DEFAULT_ACADEMIC_SEMESTER: AcademicSemesterSetting = {
  activeSemester: 1,
  periodLabel: "Ganjil 2026/2027",
};

export function parseSemesterParam(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const parsed = typeof raw === "number" ? raw : parseInt(String(raw).trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 8) return null;
  return parsed;
}

export function resolveSemesterFallback(
  userSemester?: number | null,
  requestedSemester?: number | null,
  activeSemester = 1,
): number {
  const validRequested = parseSemesterParam(requestedSemester);
  if (validRequested !== null) return validRequested;

  const validUser = parseSemesterParam(userSemester);
  if (validUser !== null) return validUser;

  const validActive = parseSemesterParam(activeSemester);
  return validActive ?? 1;
}
