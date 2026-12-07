import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { resolveCourseId } from "@/lib/course-resolver";
import { getAuthSecret } from "@/lib/auth-secret";
import { canManageTargetScope, hasSuperManagerRole } from "@/lib/task-access";
import { normalizeSafeHttpUrl, sanitizeVaultExtraLinks } from "@/lib/url-safety";
import { Kelas, Prodi, type Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

const AUTHORIZED_ROLES = ["ADMIN", "OWNER", "PJ_KELAS", "PJ_MATKUL", "KETUA_ANGKATAN"];
const VALID_PRODIS = new Set<string>(Object.values(Prodi));
const VALID_KELAS = new Set<string>(Object.values(Kelas));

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

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Belum masuk" }, { status: 401 });
    }

    const isSuperManager = hasSuperManagerRole(user.roles);
    const { searchParams } = new URL(req.url);
    const rawProdi = searchParams.get("prodi")?.trim() || null;
    const rawKelas = searchParams.get("kelas")?.trim() || null;
    const courseName = searchParams.get("courseName")?.trim() || null;
    const courseId = searchParams.get("courseId")?.trim() || null;

    if (rawProdi && !VALID_PRODIS.has(rawProdi)) {
      return NextResponse.json({ error: "Program studi tidak valid" }, { status: 400 });
    }
    if (rawKelas && !VALID_KELAS.has(rawKelas)) {
      return NextResponse.json({ error: "Kelas tidak valid" }, { status: 400 });
    }

    const prodi: Prodi = isSuperManager && rawProdi ? (rawProdi as Prodi) : (user.prodi || "INFORMATIKA");
    const kelas: Kelas | null = isSuperManager && rawKelas ? (rawKelas as Kelas) : user.kelas;

    const andConditions: Prisma.CourseVaultWhereInput[] = [{ prodi }];

    if (courseName) {
      andConditions.push({ courseName: { equals: courseName, mode: "insensitive" } });
    }

    if (courseId) {
      andConditions.push({
        OR: [{ courseId }, { courseName: { equals: courseId.replace(/^sched-/, ""), mode: "insensitive" } }],
      });
    }

    if (kelas) {
      andConditions.push({
        OR: [{ kelas }, { kelas: null }],
      });
    } else if (!isSuperManager) {
      andConditions.push({ kelas: null });
    }

    const vaults = await prisma.courseVault.findMany({
      where: { AND: andConditions },
      include: {
        updatedBy: {
          select: {
            id: true,
            username: true,
            avatar: true,
          },
        },
      },
      orderBy: [{ courseName: "asc" }, { updatedAt: "desc" }],
    });

    return NextResponse.json({ vaults });
  } catch (error) {
    console.error("[GET /api/vault]", error);
    return NextResponse.json({ error: "Gagal memuat data vault" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthedUser(req);
    if (!user) {
      return NextResponse.json({ error: "Belum masuk" }, { status: 401 });
    }

    const userRoles = (user.roles || []) as string[];
    const isAuthorized = userRoles.some((r) => AUTHORIZED_ROLES.includes(r));

    if (!isAuthorized) {
      return NextResponse.json({ error: "Akses ditolak. Hanya PJ Mata Kuliah, PJ Kelas, dan Admin yang dapat mengelola Course Vault." }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
    }
    const rawCourseName = typeof body.courseName === "string" ? body.courseName.trim().slice(0, 120) : "";

    if (!rawCourseName) {
      return NextResponse.json({ error: "Nama mata kuliah wajib diisi" }, { status: 400 });
    }

    if (body.prodi !== undefined && body.prodi !== null && (typeof body.prodi !== "string" || !VALID_PRODIS.has(body.prodi))) {
      return NextResponse.json({ error: "Program studi tidak valid" }, { status: 400 });
    }
    if (body.kelas !== undefined && body.kelas !== null && body.kelas !== "" && (typeof body.kelas !== "string" || !VALID_KELAS.has(body.kelas))) {
      return NextResponse.json({ error: "Kelas tidak valid" }, { status: 400 });
    }

    const targetProdi: Prodi = (body.prodi as Prodi | undefined) || user.prodi || "INFORMATIKA";
    const targetKelas: Kelas | null =
      body.kelas === "" || body.kelas === null
        ? null
        : body.kelas === undefined
          ? (user.kelas ?? null)
          : (body.kelas as Kelas);

    if (!canManageTargetScope(user, targetProdi, targetKelas)) {
      return NextResponse.json({ error: "Kamu hanya dapat mengelola vault untuk prodi dan kelasmu sendiri" }, { status: 403 });
    }

    const parsedSem = typeof body.semester === "number" ? body.semester : body.semester ? parseInt(String(body.semester), 10) : NaN;
    const targetSemester = Number.isInteger(parsedSem) && parsedSem >= 1 && parsedSem <= 8 ? parsedSem : null;

    // Resolve courseId into database if possible
    let resolvedCourseId = typeof body.courseId === "string" ? body.courseId.trim() : null;
    if (!resolvedCourseId || resolvedCourseId.startsWith("sched-")) {
      try {
        resolvedCourseId = await resolveCourseId(rawCourseName, targetProdi, targetKelas);
      } catch (e) {
        console.warn("[POST /api/vault] Gagal resolve courseId:", e);
        resolvedCourseId = null;
      }
    }

    const driveUrl = normalizeSafeHttpUrl(typeof body.driveUrl === "string" ? body.driveUrl : null);
    const modulUrl = normalizeSafeHttpUrl(typeof body.modulUrl === "string" ? body.modulUrl : null);
    const silabusUrl = normalizeSafeHttpUrl(typeof body.silabusUrl === "string" ? body.silabusUrl : null);
    const communityUrl = normalizeSafeHttpUrl(typeof body.communityUrl === "string" ? body.communityUrl : null);
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 4000) || null : null;
    const extraLinks = sanitizeVaultExtraLinks(body.extraLinks) as unknown as Prisma.InputJsonValue;

    const vault = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`vault:${targetProdi}:${targetKelas ?? "ALL"}:${rawCourseName.toLowerCase()}`}))`;
      const existing = await tx.courseVault.findFirst({
        where: {
          courseName: { equals: rawCourseName, mode: "insensitive" },
          prodi: targetProdi,
          kelas: targetKelas,
        },
        select: { id: true },
      });

      const includeAuthor = {
        updatedBy: {
          select: {
            id: true,
            username: true,
            avatar: true,
          },
        },
      };

      if (existing) {
        return tx.courseVault.update({
          where: { id: existing.id },
          data: {
            courseId: resolvedCourseId || undefined,
            semester: targetSemester ?? undefined,
            driveUrl,
            modulUrl,
            silabusUrl,
            communityUrl,
            notes,
            extraLinks,
            updatedById: user.id,
          },
          include: includeAuthor,
        });
      }

      return tx.courseVault.create({
        data: {
          courseId: resolvedCourseId || null,
          courseName: rawCourseName,
          prodi: targetProdi,
          kelas: targetKelas,
          semester: targetSemester,
          driveUrl,
          modulUrl,
          silabusUrl,
          communityUrl,
          notes,
          extraLinks,
          updatedById: user.id,
        },
        include: includeAuthor,
      });
    });

    return NextResponse.json({
      success: true,
      vault,
      message: "Data Course Vault berhasil disimpan!",
    });
  } catch (error) {
    console.error("[POST /api/vault]", error);
    return NextResponse.json({ error: "Gagal menyimpan data vault" }, { status: 500 });
  }
}
