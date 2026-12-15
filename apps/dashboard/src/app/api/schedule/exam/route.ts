import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { Kelas, Prodi } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  examGuidelineSettingKey,
  normalizeExamCourseKey,
  sanitizeExamGuidelineMap,
} from "@/lib/schedule/exam/guidelines";
import type { ExamGuideline } from "@/types";

export const dynamic = "force-dynamic";

const VALID_PRODIS = new Set<string>(Object.values(Prodi));
const VALID_KELAS = new Set<string>(Object.values(Kelas));

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { prodi: true, kelas: true, semester: true },
    });

    const { searchParams } = request.nextUrl;
    const typeParam = searchParams.get("type")?.toUpperCase() === "UAS" ? "UAS" : "UTS";
    const rawProdiParam = searchParams.get("prodi")?.trim() || null;
    if (rawProdiParam && !VALID_PRODIS.has(rawProdiParam)) {
      return NextResponse.json({ success: false, error: "Program studi tidak valid." }, { status: 400 });
    }
    const prodiParam: Prodi = (rawProdiParam as Prodi | null) || user?.prodi || "INFORMATIKA";

    const semesterParam = searchParams.get("semester");
    const rawKelasParam = searchParams.get("kelas")?.trim() || null;
    if (rawKelasParam && rawKelasParam !== "all" && !VALID_KELAS.has(rawKelasParam)) {
      return NextResponse.json({ success: false, error: "Kelas tidak valid." }, { status: 400 });
    }
    const kelasParam = rawKelasParam && rawKelasParam !== "all" ? (rawKelasParam as Kelas) : null;
    const agamaParam = searchParams.get("agama");

    const whereClause: {
      type: "UTS" | "UAS";
      prodi: Prodi;
      semester?: number;
      OR?: Array<{ kelas: Kelas } | { courseName: { contains: string; mode: "insensitive" } }>;
    } = {
      type: typeParam,
      prodi: prodiParam,
    };

    if (semesterParam && semesterParam !== "all") {
      const parsedSem = parseInt(semesterParam, 10);
      if (Number.isInteger(parsedSem) && parsedSem >= 1 && parsedSem <= 8) {
        whereClause.semester = parsedSem;
      }
    }

    if (kelasParam) {
      // Include user's class OR any Agama courses so batch-wide religion classes (Kristen, Katholik, Budha) can be matched
      whereClause.OR = [
        { kelas: kelasParam },
        { courseName: { contains: "Agama", mode: "insensitive" } },
      ];
    }

    const guidelinePrefix = `exam_guidelines:${typeParam}:${prodiParam}:`;

    const [exams, guidelineRows] = await Promise.all([
      prisma.examSchedule.findMany({
        where: whereClause,
        orderBy: [{ dayNum: "asc" }, { startTime: "asc" }, { kelas: "asc" }],
      }),
      prisma.systemSetting
        .findMany({
          where: { key: { startsWith: guidelinePrefix } },
          select: { key: true, value: true },
        })
        .catch(() => []),
    ]);

    const guidelineBySettingKey = new Map<string, Record<string, ExamGuideline>>();
    for (const row of guidelineRows) {
      try {
        const parsed = JSON.parse(row.value);
        guidelineBySettingKey.set(row.key, sanitizeExamGuidelineMap(parsed));
      } catch {
        // Ignore corrupted JSON entry safely
      }
    }

    const matchesAgamaFilter = (
      exam: { courseName: string; kelas: string },
      filter: string | null | undefined,
      targetKelas: string | null,
    ): boolean => {
      const norm = exam.courseName.toLowerCase();
      if (!norm.includes("agama")) return true;

      // In grand view without explicit filter, show all
      if (!filter && (!targetKelas || targetKelas === "all")) {
        return true;
      }

      const selected = (filter || "islam").trim().toLowerCase();
      if (selected === "semua" || selected === "all") return true;

      if (selected === "kristen") return norm.includes("kristen");
      if (selected === "katholik" || selected === "katolik") return norm.includes("katholik") || norm.includes("katolik");
      if (selected === "budha" || selected === "buddha") return norm.includes("budha") || norm.includes("buddha");
      if (selected === "hindu") return norm.includes("hindu");
      if (selected === "konghucu" || selected === "khonghucu") return norm.includes("konghucu") || norm.includes("khonghucu");

      // Default: Islam -> must match "islam" AND if a target class is given, must match that target class
      if (norm.includes("islam")) {
        return !targetKelas || targetKelas === "all" || exam.kelas === targetKelas;
      }

      return false;
    };

    const filteredExams = exams
      .filter((e) => matchesAgamaFilter(e, agamaParam, kelasParam))
      .map((exam) => {
        const settingKey = examGuidelineSettingKey(typeParam, exam.prodi, exam.semester, exam.kelas);
        const courseKey = normalizeExamCourseKey(exam.courseName);
        const directGuideline = guidelineBySettingKey.get(settingKey)?.[courseKey] ?? null;

        // Fallback to active target class if course is an Agama session stored under a single host class
        const fallbackKey = kelasParam
          ? examGuidelineSettingKey(typeParam, prodiParam, exam.semester, kelasParam)
          : null;
        const fallbackGuideline = fallbackKey
          ? guidelineBySettingKey.get(fallbackKey)?.[courseKey] ?? null
          : null;

        return {
          ...exam,
          guideline: directGuideline ?? fallbackGuideline,
        };
      });

    return NextResponse.json({
      success: true,
      type: typeParam,
      prodi: prodiParam,
      count: filteredExams.length,
      exams: filteredExams,
    });
  } catch (error) {
    console.error("[GET /api/schedule/exam]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Gagal memuat jadwal ujian.",
      },
      { status: 500 },
    );
  }
}

