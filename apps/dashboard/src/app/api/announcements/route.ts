import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { Kelas, type Prisma, Prodi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAuthSecret } from "@/lib/auth-secret";
import { canManageTargetScope, hasSuperManagerRole } from "@/lib/task-access";

const VALID_PRODI = Object.values(Prodi) as string[];
const VALID_KELAS = Object.values(Kelas) as string[];

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    const userId = (token?.userId ?? token?.discordId) as string | undefined;
    if (!token || !userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, prodi: true, kelas: true, roles: true },
    });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const isSuperManager = hasSuperManagerRole(user.roles);
    const { searchParams } = new URL(req.url);
    const prodiParam = searchParams.get("prodi");
    const kelasParam = searchParams.get("kelas");

    const andConditions: Prisma.AnnouncementWhereInput[] = [
      {
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    ];

    if (isSuperManager) {
      if (prodiParam && VALID_PRODI.includes(prodiParam)) {
        andConditions.push({ OR: [{ prodi: null }, { prodi: prodiParam as Prodi }] });
      }
      if (kelasParam && VALID_KELAS.includes(kelasParam)) {
        andConditions.push({ OR: [{ kelas: null }, { kelas: kelasParam as Kelas }] });
      }
    } else {
      andConditions.push(user.prodi ? { OR: [{ prodi: null }, { prodi: user.prodi }] } : { prodi: null });
      andConditions.push(user.kelas ? { OR: [{ kelas: null }, { kelas: user.kelas }] } : { kelas: null });
    }

    const announcements = await prisma.announcement.findMany({
      where: { AND: andConditions },
      orderBy: [
        { isPinned: "desc" },
        { createdAt: "desc" }
      ],
      include: {
        author: {
          select: { username: true, avatar: true }
        }
      }
    });

    return NextResponse.json({ announcements });
  } catch (error) {
    console.error("[Announcements GET]", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    
    const userId = (token.userId ?? token.discordId) as string | undefined;
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, prodi: true, kelas: true, roles: true }
    });

    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    const isPrivileged = user.roles.some((r: string) => 
      ['PJ_KELAS', 'PJ_MATKUL', 'ADMIN', 'OWNER', 'KETUA_ANGKATAN'].includes(r)
    );

    if (!isPrivileged) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }
    const { title, content, prodi, kelas, isPinned, expiresAt } = body;

    if (typeof title !== "string" || !title.trim() || typeof content !== "string" || !content.trim()) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const resolvedProdi = typeof prodi === "string" && VALID_PRODI.includes(prodi) ? (prodi as Prodi) : null;
    const resolvedKelas = typeof kelas === "string" && VALID_KELAS.includes(kelas) ? (kelas as Kelas) : null;

    if (!canManageTargetScope(user, resolvedProdi, resolvedKelas)) {
      return NextResponse.json({ error: "Forbidden for target scope" }, { status: 403 });
    }

    let parsedExpiresAt: Date | null = null;
    if (expiresAt !== undefined && expiresAt !== null && expiresAt !== "") {
      const d = new Date(String(expiresAt));
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json({ error: "Invalid expiresAt date" }, { status: 400 });
      }
      parsedExpiresAt = d;
    }

    const newAnnouncement = await prisma.announcement.create({
      data: {
        title: title.trim().slice(0, 160),
        content: content.trim().slice(0, 4000),
        authorId: userId,
        prodi: resolvedProdi,
        kelas: resolvedKelas,
        isPinned: Boolean(isPinned),
        expiresAt: parsedExpiresAt,
      },
      include: {
        author: {
          select: { username: true, avatar: true }
        }
      }
    });

    return NextResponse.json(newAnnouncement);
  } catch (error) {
    console.error("[Announcements POST]", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
