import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { Prodi, Kelas } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { syncCurrentUser } from "@/lib/discord";
import { matchesAgamaFilter } from "@/lib/schedule/constants";
import { generateCourseCode } from "@/lib/course-code";
import { getAuthSecret } from "@/lib/auth-secret";
import { hasSuperManagerRole } from "@/lib/task-access";

export const dynamic = "force-dynamic";

async function getAuthedUser(req: NextRequest) {
  const token = await getToken({
    req,
    secret: getAuthSecret(),
  });

  const userId = (token?.userId ?? token?.discordId) as string | undefined;
  if (!userId) {
    return null;
  }

  return prisma.user.findUnique({
    where: {
      id: userId,
    },
  });
}

function isValidProdi(value: unknown): value is Prodi {
  return Object.values(Prodi).includes(value as Prodi);
}

function isValidKelas(value: unknown): value is Kelas {
  return Object.values(Kelas).includes(value as Kelas);
}

export async function GET(req: NextRequest) {
  try {
    let user = await getAuthedUser(req);

    if (!user) {
      return NextResponse.json({ error: "Belum masuk" }, { status: 401 });
    }

    if (!user.prodi && user.discordId) {
      try {
        await syncCurrentUser(user.discordId);
        const refreshed = await prisma.user.findUnique({ where: { id: user.id } });
        if (refreshed) user = refreshed;
      } catch (err) {
        console.warn("[GET /api/courses] Auto-sync profil gagal:", err);
      }
    }

    const { searchParams } = new URL(req.url);
    const semesterParam = searchParams.get("semester");
    const parsedSemester = semesterParam ? parseInt(semesterParam, 10) : NaN;
    const targetSemester =
      Number.isInteger(parsedSemester) && parsedSemester >= 1 && parsedSemester <= 8
        ? parsedSemester
        : (user.semester ?? 1);

    const targetProdi = user.prodi ?? "INFORMATIKA";
    const targetKelas = user.kelas;

    /*
     * Ambil courses resmi dan jadwal aktif semester ini secara paralel
     */
    const [dbCourses, activeSchedules] = await Promise.all([
      prisma.course.findMany({
        where: {
          prodi: targetProdi,
          ...(targetKelas
            ? {
                OR: [{ kelas: targetKelas }, { kelas: null }, { name: { contains: "Olahraga", mode: "insensitive" } }, { name: { contains: "Agama", mode: "insensitive" } }],
              }
            : {}),
        },
        include: {
          schedules: {
            where: {
              semester: targetSemester,
            },
            select: {
              day: true,
              startTime: true,
              endTime: true,
              room: true,
              lecturer: true,
            },
          },
        },
        orderBy: [{ code: "asc" }, { name: "asc" }],
      }),
      prisma.schedule.findMany({
        where: {
          prodi: targetProdi,
          semester: targetSemester,
          ...(targetKelas
            ? {
                OR: [{ kelas: targetKelas }, { courseName: { contains: "Olahraga", mode: "insensitive" } }, { courseName: { contains: "Agama", mode: "insensitive" } }],
              }
            : {}),
        },
        select: {
          courseId: true,
          courseName: true,
          room: true,
          lecturer: true,
          day: true,
          startTime: true,
          endTime: true,
        },
      }),
    ]);

    // Buat map agar unik per nama mata kuliah
    const combinedCourses = [...dbCourses];

    for (const schedule of activeSchedules) {
      const normName = schedule.courseName.toLowerCase().trim();
      const existingCourse = combinedCourses.find((c) => c.name.toLowerCase().trim() === normName);

      if (existingCourse) {
        // Tambahkan schedule jika belum ada di course ini
        const hasSched = existingCourse.schedules.some((s) => s.day === schedule.day && s.startTime === schedule.startTime && s.endTime === schedule.endTime);
        if (!hasSched) {
          existingCourse.schedules.push({
            day: schedule.day,
            startTime: schedule.startTime,
            endTime: schedule.endTime,
            room: schedule.room,
            lecturer: schedule.lecturer,
          });
        }
      } else {
        combinedCourses.push({
          id: schedule.courseId ?? `sched-${encodeURIComponent(schedule.courseName)}`,
          code: generateCourseCode(schedule.courseName),
          name: schedule.courseName,
          prodi: user.prodi ?? ("INFORMATIKA" as Prodi),
          kelas: user.kelas ?? null,
          pjMatkulId: null,
          schedules: [
            {
              day: schedule.day,
              startTime: schedule.startTime,
              endTime: schedule.endTime,
              room: schedule.room,
              lecturer: schedule.lecturer,
            },
          ],
        } as unknown as (typeof dbCourses)[number]);
      }
    }

    return NextResponse.json({
      courses: combinedCourses,
      semester: targetSemester,
    });
  } catch (error) {
    console.error("[GET /api/courses]", error);

    return NextResponse.json({ error: "Gagal memuat mata kuliah" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthedUser(req);

    if (!user) {
      return NextResponse.json({ error: "Belum masuk" }, { status: 401 });
    }

    const isAdmin = hasSuperManagerRole(user.roles);

    if (!isAdmin) {
      return NextResponse.json({ error: "Hanya administrator yang dapat menambahkan mata kuliah" }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
    }

    const code = typeof body.code === "string" ? body.code.trim().toUpperCase().slice(0, 24) : "";

    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";

    const prodi = body.prodi;
    const kelas = body.kelas === null || body.kelas === undefined || body.kelas === "" ? null : body.kelas;

    if (!code) {
      return NextResponse.json({ error: "Kode mata kuliah wajib diisi" }, { status: 400 });
    }

    if (!name) {
      return NextResponse.json({ error: "Nama mata kuliah wajib diisi" }, { status: 400 });
    }

    if (!isValidProdi(prodi)) {
      return NextResponse.json({ error: "Program studi tidak valid" }, { status: 400 });
    }

    if (kelas !== null && !isValidKelas(kelas)) {
      return NextResponse.json({ error: "Kelas tidak valid" }, { status: 400 });
    }

    const existingCourse = await prisma.course.findFirst({
      where: {
        code,
        prodi,
        kelas,
      },
      select: { id: true },
    });

    if (existingCourse) {
      return NextResponse.json({ error: "Mata kuliah dengan kode tersebut sudah ada" }, { status: 409 });
    }

    const course = await prisma.course.create({
      data: {
        code,
        name,
        prodi,
        kelas,
      },
    });

    return NextResponse.json(
      {
        course,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[POST /api/courses]", error);

    return NextResponse.json(
      {
        error: "Gagal menambahkan mata kuliah",
      },
      { status: 500 },
    );
  }
}
