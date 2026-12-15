import { prisma } from "@/lib/prisma";
import { canonicalCourseKey, cleanCourseName, generateCourseCode } from "@/lib/course-code";
import type { Kelas, Prodi } from "@prisma/client";

/**
 * Resolves or safely creates a course record from a course identifier or synthetic ID.
 * Prevents @@unique([code, prodi, kelas]) constraint violations by generating unique codes
 * based on the course name initials + numeric suffix.
 */
export async function resolveCourseId(courseIdInput: string | null | undefined, targetProdi: Prodi = "INFORMATIKA", targetKelas: Kelas | null = null): Promise<string | null> {
  if (!courseIdInput || typeof courseIdInput !== "string") {
    return null;
  }

  const input = courseIdInput.trim();
  if (!input) {
    return null;
  }

  // 1. Direct ID lookup in the Course table
  try {
    const byId = await prisma.course.findUnique({
      where: { id: input },
    });
    if (byId) {
      return byId.id;
    }
  } catch {
    // If input is not a valid UUID/CUID, findUnique may fail safely
  }

  // 2. Decode synthetic schedule IDs (e.g., "sched-Algoritma%20Pemrograman")
  let targetName = input;
  if (input.startsWith("sched-")) {
    try {
      targetName = decodeURIComponent(input.replace(/^sched-/, "")).trim();
    } catch {
      return null;
    }
  }

  targetName = cleanCourseName(targetName).slice(0, 120).trim();
  if (!targetName) {
    return null;
  }

  // 3. Search for an existing course by canonical name scoped to target prodi & class/global
  const targetKey = canonicalCourseKey(targetName);
  const prodiCourses = await prisma.course.findMany({
    where: {
      prodi: targetProdi,
      OR: targetKelas ? [{ kelas: targetKelas }, { kelas: null }] : [{ kelas: null }],
    },
    orderBy: [{ kelas: "desc" }],
    select: { id: true, name: true, kelas: true },
  });
  const existing = prodiCourses.find((c) => canonicalCourseKey(c.name) === targetKey);

  if (existing) {
    return existing.id;
  }

  // 4. Atomically find-or-create with unique readable code under a prodi-scoped lock
  const baseCode = generateCourseCode(targetName);

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`course-resolve:${targetProdi}:${targetKelas ?? "ALL"}:${targetName.toLowerCase()}`}))`;

      const lockedExisting = await tx.course.findFirst({
        where: {
          name: { equals: targetName, mode: "insensitive" },
          prodi: targetProdi,
          OR: targetKelas ? [{ kelas: targetKelas }, { kelas: null }] : [{ kelas: null }],
        },
        orderBy: [{ kelas: "desc" }],
      });
      if (lockedExisting) {
        return lockedExisting.id;
      }

      let candidateCode = baseCode;
      let suffix = 1;

      while (suffix <= 50) {
        const conflict = await tx.course.findFirst({
          where: {
            code: candidateCode,
            prodi: targetProdi,
            kelas: targetKelas,
          },
          select: { id: true },
        });

        if (!conflict) {
          break;
        }

        suffix++;
        candidateCode = `${baseCode}${suffix}`;
      }

      const created = await tx.course.create({
        data: {
          code: candidateCode,
          name: targetName,
          prodi: targetProdi,
          kelas: targetKelas,
        },
      });
      return created.id;
    });
  } catch (err) {
    console.error("[resolveCourseId] Gagal membuat course baru:", err);

    const fallback = await prisma.course.findFirst({
      where: {
        name: { equals: targetName, mode: "insensitive" },
        prodi: targetProdi,
      },
    });

    return fallback ? fallback.id : null;
  }
}
