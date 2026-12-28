import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAuthSecret } from "@/lib/auth-secret";
import { resolveCourseId } from "@/lib/course-resolver";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const userId = (token.userId ?? token.discordId) as string;
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    const { searchParams } = new URL(req.url);
    const courseId = searchParams.get("courseId");
    const courseName = searchParams.get("courseName");

    const whereClause: Prisma.CourseDiscussionWhereInput = {
      OR: [
        { prodi: user.prodi, kelas: user.kelas },
        { prodi: user.prodi, kelas: null },
        { prodi: null, kelas: null },
      ],
    };

    if (courseId) {
      whereClause.courseId = courseId;
    } else if (courseName) {
      whereClause.courseName = courseName;
    }

    let discussions;
    try {
      discussions = await prisma.courseDiscussion.findMany({
        where: whereClause,
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        include: {
          author: {
            select: { id: true, username: true, avatar: true },
          },
          replies: {
            include: {
              author: {
                select: { id: true, username: true, avatar: true },
              },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      });
    } catch (err) {
      const code = err && typeof err === "object" && "code" in err ? (err as { code?: string }).code : undefined;
      if (code !== "P2022" && code !== "P2021") throw err;
      // Fallback before `prisma db push` adds isSolved/acceptedReplyId columns
      const legacy = await prisma.courseDiscussion.findMany({
        where: whereClause,
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          courseId: true,
          courseName: true,
          prodi: true,
          kelas: true,
          title: true,
          content: true,
          isPinned: true,
          authorId: true,
          createdAt: true,
          updatedAt: true,
          author: {
            select: { id: true, username: true, avatar: true },
          },
          replies: {
            include: {
              author: {
                select: { id: true, username: true, avatar: true },
              },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      });
      discussions = legacy.map((item) => ({ ...item, isSolved: false, acceptedReplyId: null }));
    }

    return NextResponse.json({ discussions });
  } catch (error) {
    console.error("[GET /api/discussions]", error);
    return NextResponse.json({ error: "Gagal memuat diskusi" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const userId = (token.userId ?? token.discordId) as string;
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
    }
    const { courseId, courseName, title, content, isPinned } = body;

    if (typeof title !== "string" || !title.trim() || typeof content !== "string" || !content.trim()) {
      return NextResponse.json({ error: "Judul dan isi diskusi wajib diisi" }, { status: 400 });
    }
    if (title.trim().length > 160) {
      return NextResponse.json({ error: "Judul diskusi maksimal 160 karakter" }, { status: 400 });
    }
    if (content.trim().length > 4000) {
      return NextResponse.json({ error: "Isi diskusi maksimal 4000 karakter" }, { status: 400 });
    }

    // Proteksi anti-spam / rate limit 15 detik
    const recentDiscussion = await prisma.courseDiscussion.findFirst({
      where: {
        authorId: user.id,
        createdAt: { gte: new Date(Date.now() - 15 * 1000) },
      },
    });

    if (recentDiscussion) {
      return NextResponse.json(
        { error: "Mohon tunggu 15 detik sebelum membuat diskusi baru." },
        { status: 429 },
      );
    }

    const isPrivileged = user.roles?.some((r) => ["ADMIN", "OWNER", "PJ_KELAS", "PJ_MATKUL", "KETUA_ANGKATAN"].includes(r));

    const resolvedCourseId =
      typeof courseId === "string" && courseId.trim()
        ? await resolveCourseId(courseId.trim().slice(0, 120), user.prodi ?? "INFORMATIKA", user.kelas ?? null)
        : null;

    const discussion = await prisma.courseDiscussion.create({
      data: {
        courseId: resolvedCourseId,
        courseName: typeof courseName === "string" && courseName.trim() ? courseName.trim().slice(0, 120) : null,
        prodi: user.prodi,
        kelas: user.kelas,
        title: title.trim(),
        content: content.trim(),
        isPinned: Boolean(isPrivileged && isPinned),
        authorId: user.id,
      },
      include: {
        author: {
          select: { id: true, username: true, avatar: true },
        },
        replies: true,
      },
    });

    return NextResponse.json({ discussion }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/discussions]", error);
    return NextResponse.json({ error: "Gagal membuat diskusi" }, { status: 500 });
  }
}
