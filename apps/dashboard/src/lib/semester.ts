import { prisma } from "@/lib/prisma";
import {
  DEFAULT_ACADEMIC_SEMESTER,
  VALID_SEMESTERS,
  parseSemesterParam,
  resolveSemesterFallback,
  type AcademicSemesterSetting,
} from "./semester-shared";

export {
  DEFAULT_ACADEMIC_SEMESTER,
  VALID_SEMESTERS,
  parseSemesterParam,
  resolveSemesterFallback,
};
export type { AcademicSemesterSetting };

export async function getActiveSemesterSetting(): Promise<AcademicSemesterSetting> {
  try {
    const [semRow, periodRow] = await Promise.all([
      prisma.systemSetting.findUnique({ where: { key: "active_semester" } }),
      prisma.systemSetting.findUnique({ where: { key: "academic_period" } }),
    ]);

    const parsedSem = parseSemesterParam(semRow?.value) ?? DEFAULT_ACADEMIC_SEMESTER.activeSemester;
    const periodLabel =
      typeof periodRow?.value === "string" && periodRow.value.trim()
        ? periodRow.value.trim().slice(0, 80)
        : DEFAULT_ACADEMIC_SEMESTER.periodLabel;

    return {
      activeSemester: parsedSem,
      periodLabel,
    };
  } catch (err) {
    console.warn("[semester] Failed to read active_semester setting, using default:", err);
    return DEFAULT_ACADEMIC_SEMESTER;
  }
}

export async function getActiveSemester(): Promise<number> {
  const setting = await getActiveSemesterSetting();
  return setting.activeSemester;
}

export async function resolveEffectiveSemester(
  userSemester?: number | null,
  requestedSemester?: number | null,
): Promise<number> {
  const validRequested = parseSemesterParam(requestedSemester);
  if (validRequested !== null) return validRequested;

  const validUser = parseSemesterParam(userSemester);
  if (validUser !== null) return validUser;

  return getActiveSemester();
}

export async function saveActiveSemesterSetting(
  payload: { activeSemester: number; periodLabel?: string },
  userId?: string,
): Promise<AcademicSemesterSetting> {
  const sem = parseSemesterParam(payload.activeSemester);
  if (sem === null) {
    throw new Error("Semester aktif tidak valid. Harus angka 1 sampai 8.");
  }

  const label =
    typeof payload.periodLabel === "string" && payload.periodLabel.trim()
      ? payload.periodLabel.trim().slice(0, 80)
      : undefined;

  await prisma.$transaction([
    prisma.systemSetting.upsert({
      where: { key: "active_semester" },
      create: {
        key: "active_semester",
        value: String(sem),
        description: "Semester akademik default untuk user baru dan fallback global",
        updatedById: userId ?? null,
      },
      update: {
        value: String(sem),
        updatedById: userId ?? null,
      },
    }),
    ...(label
      ? [
          prisma.systemSetting.upsert({
            where: { key: "academic_period" },
            create: {
              key: "academic_period",
              value: label,
              description: "Label periode akademik berjalan (mis. Genap 2026/2027)",
              updatedById: userId ?? null,
            },
            update: {
              value: label,
              updatedById: userId ?? null,
            },
          }),
        ]
      : []),
  ]);

  return getActiveSemesterSetting();
}
