import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { Kelas, type Prisma, Prodi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAuthSecret } from "@/lib/auth-secret";
import { canonicalCourseKey, cleanCourseName, formatCourseCode } from "@/lib/course-code";
import { hasSuperManagerRole } from "@/lib/task-access";

export const dynamic = "force-dynamic";

const VALID_PRODIS = new Set<string>(Object.values(Prodi));
const VALID_KELAS = new Set<string>(Object.values(Kelas));

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    
    const userId = (token.userId ?? token.discordId) as string | undefined;
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().slice(0, 100);
    const reqProdi = searchParams.get("prodi")?.trim() || null;
    const reqKelas = searchParams.get("kelas")?.trim() || null;

    if (q.length < 2) {
      return NextResponse.json({ tasks: [], courses: [] });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, prodi: true, kelas: true, roles: true },
    });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const isSuperManager = hasSuperManagerRole(user.roles);
    const prodi: Prodi | null =
      isSuperManager && reqProdi && VALID_PRODIS.has(reqProdi) ? (reqProdi as Prodi) : user.prodi;
    const kelas: Kelas | null =
      isSuperManager && reqKelas && VALID_KELAS.has(reqKelas) ? (reqKelas as Kelas) : user.kelas;

    const visibilityConditions: Prisma.TaskWhereInput[] = [
      { scope: "PERSONAL", createdById: user.id },
      { scope: "PERSONAL", assignedTo: user.id },
      {
        scope: "GROUP",
        OR: [{ createdById: user.id }, { members: { some: { userId: user.id } } }],
      },
    ];

    if (isSuperManager && (!reqProdi || !reqKelas)) {
      visibilityConditions.push({
        scope: "CLASS",
        ...(prodi ? { OR: [{ prodi: null }, { prodi }] } : {}),
        ...(kelas ? { kelas } : {}),
      });
    } else if (prodi && kelas) {
      visibilityConditions.push({
        scope: "CLASS",
        AND: [
          { OR: [{ prodi: null }, { prodi }] },
          { OR: [{ kelas: null }, { kelas }] },
        ],
      });
    } else {
      visibilityConditions.push({ scope: "CLASS", prodi: null, kelas: null });
    }

    const tasksWhere: Prisma.TaskWhereInput = {
      AND: [
        {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
          ],
        },
        { OR: visibilityConditions },
      ],
    };

    const coursesWhere: Prisma.CourseWhereInput = {
      AND: [
        {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { code: { contains: q, mode: "insensitive" } },
          ],
        },
        ...(prodi ? [{ prodi }] : []),
      ],
    };

    const [tasks, courses] = await Promise.all([
      prisma.task.findMany({
        where: tasksWhere,
        take: 5,
        include: {
          course: true,
          userProgress: {
            where: { userId: user.id },
            select: { status: true },
          },
        },
      }),
      prisma.course.findMany({
        where: coursesWhere,
        take: 10,
      }),
    ]);

    const mappedTasks = tasks.map(({ userProgress, ...task }) => ({
      ...task,
      status: task.scope === "CLASS" ? (userProgress[0]?.status ?? "TODO") : task.status,
    }));

    const dedupedCoursesMap = new Map<string, (typeof courses)[number]>();
    for (const course of courses) {
      const cleanName = cleanCourseName(course.name);
      const key = canonicalCourseKey(cleanName);
      if (!key) continue;
      if (!dedupedCoursesMap.has(key) || !course.name.trim().endsWith("...")) {
        dedupedCoursesMap.set(key, {
          ...course,
          name: cleanName,
          code: formatCourseCode(course.code, cleanName),
        });
      }
    }

    return NextResponse.json({ tasks: mappedTasks, courses: Array.from(dedupedCoursesMap.values()).slice(0, 5) });
  } catch (error) {
    console.error("[Search GET]", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
