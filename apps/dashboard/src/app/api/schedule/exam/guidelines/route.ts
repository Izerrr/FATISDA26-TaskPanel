import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { Kelas, Prodi } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canManageTargetScope } from "@/lib/task-access";
import {
  VALID_EXAM_NATURES,
  examGuidelineSettingKey,
  normalizeExamCourseKey,
  sanitizeExamGuidelineMap,
} from "@/lib/schedule/exam/guidelines";
import type { ExamGuideline, ExamNatureType, ExamType } from "@/types";

export const dynamic = "force-dynamic";

const VALID_PRODIS = new Set<string>(Object.values(Prodi));
const VALID_KELAS = new Set<string>(Object.values(Kelas));

function parseQueryMeta(params: URLSearchParams) {
  const typeParam: ExamType = params.get("type")?.toUpperCase() === "UAS" ? "UAS" : "UTS";
  const prodiRaw = params.get("prodi")?.trim() ?? "";
  const kelasRaw = params.get("kelas")?.trim() ?? "";
  const semRaw = Number.parseInt(params.get("semester") ?? "", 10);

  if (!VALID_PRODIS.has(prodiRaw)) return null;
  if (!VALID_KELAS.has(kelasRaw)) return null;
  if (!Number.isInteger(semRaw) || semRaw < 1 || semRaw > 8) return null;

  return {
    type: typeParam,
    prodi: prodiRaw as Prodi,
    kelas: kelasRaw as Kelas,
    semester: semRaw,
  };
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
    }

    const meta = parseQueryMeta(request.nextUrl.searchParams);
    if (!meta) {
      return NextResponse.json(
        { success: false, error: "Parameter type, prodi, semester, dan kelas tidak valid." },
        { status: 400 },
      );
    }

    const key = examGuidelineSettingKey(meta.type, meta.prodi, meta.semester, meta.kelas);
    const row = await prisma.systemSetting.findUnique({ where: { key } });
    let guidelines: Record<string, ExamGuideline> = {};
    if (row?.value) {
      try {
        guidelines = sanitizeExamGuidelineMap(JSON.parse(row.value));
      } catch {
        guidelines = {};
      }
    }

    return NextResponse.json({
      success: true,
      ...meta,
      guidelines,
    });
  } catch (error) {
    console.error("[GET /api/schedule/exam/guidelines]", error);
    return NextResponse.json(
      { success: false, error: "Gagal memuat ketentuan ujian." },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  return handleUpsert(request, "single");
}

export async function POST(request: NextRequest) {
  return handleUpsert(request, "batch");
}

interface NormalizedGuidelineInput {
  courseName: string;
  natureType: ExamNatureType;
  examFormat: string;
  materialScope: string;
  equipmentNotes: string;
  clear: boolean;
}

function normalizeGuidelineInputItem(raw: unknown): NormalizedGuidelineInput | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const item = raw as Record<string, unknown>;
  const courseName =
    typeof item.courseName === "string" ? item.courseName.trim().slice(0, 120) : "";
  if (!courseName) return null;

  const rawNature = typeof item.natureType === "string" ? item.natureType.trim() : "OTHER";
  const natureType: ExamNatureType = VALID_EXAM_NATURES.has(rawNature as ExamNatureType)
    ? (rawNature as ExamNatureType)
    : "OTHER";

  return {
    courseName,
    natureType,
    examFormat: typeof item.examFormat === "string" ? item.examFormat.trim().slice(0, 600) : "",
    materialScope:
      typeof item.materialScope === "string" ? item.materialScope.trim().slice(0, 1000) : "",
    equipmentNotes:
      typeof item.equipmentNotes === "string" ? item.equipmentNotes.trim().slice(0, 1500) : "",
    clear: Boolean(item.clear),
  };
}

async function handleUpsert(request: NextRequest, mode: "single" | "batch") {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Sesi login diperlukan." },
        { status: 401 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, name: true, username: true, prodi: true, kelas: true, roles: true },
    });

    if (!user) {
      return NextResponse.json({ success: false, error: "Akun tidak ditemukan." }, { status: 404 });
    }

    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json({ success: false, error: "Payload JSON tidak valid." }, { status: 400 });
    }

    const body = rawBody as Record<string, unknown>;
    const examType: ExamType =
      typeof body.type === "string" && body.type.toUpperCase() === "UAS" ? "UAS" : "UTS";
    const prodiRaw = typeof body.prodi === "string" ? body.prodi.trim() : "";
    const kelasRaw = typeof body.kelas === "string" ? body.kelas.trim() : "";
    const semester = typeof body.semester === "number" ? body.semester : Number(body.semester);

    if (!VALID_PRODIS.has(prodiRaw) || !VALID_KELAS.has(kelasRaw)) {
      return NextResponse.json({ success: false, error: "Prodi atau kelas tidak valid." }, { status: 400 });
    }
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      return NextResponse.json({ success: false, error: "Semester harus 1–8." }, { status: 400 });
    }

    const prodi = prodiRaw as Prodi;
    const kelas = kelasRaw as Kelas;

    if (!canManageTargetScope(user, prodi, kelas)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Akses ditolak. Hanya PJ Matkul / PJ Kelas (sesuai prodi & kelas), Ketua Angkatan, atau Admin yang bisa mengisi ketentuan ujian.",
        },
        { status: 403 },
      );
    }

    let items: NormalizedGuidelineInput[] = [];
    if (mode === "batch") {
      if (!Array.isArray(body.items) || body.items.length === 0) {
        return NextResponse.json(
          { success: false, error: "Daftar mata kuliah (items) wajib diisi." },
          { status: 400 },
        );
      }
      if (body.items.length > 40) {
        return NextResponse.json(
          { success: false, error: "Maksimal 40 mata kuliah dalam satu batch." },
          { status: 400 },
        );
      }
      items = body.items
        .map(normalizeGuidelineInputItem)
        .filter((x): x is NormalizedGuidelineInput => x !== null);
      if (items.length === 0) {
        return NextResponse.json(
          { success: false, error: "Tidak ada data mata kuliah valid untuk disimpan." },
          { status: 400 },
        );
      }
    } else {
      const single = normalizeGuidelineInputItem(body);
      if (!single) {
        return NextResponse.json(
          { success: false, error: "Nama mata kuliah wajib diisi." },
          { status: 400 },
        );
      }
      items = [single];
    }

    const settingKey = examGuidelineSettingKey(examType, prodi, semester, kelas);
    const updatedByName = user.name?.trim() || user.username;
    const nowIso = new Date().toISOString();
    const savedEntries: ExamGuideline[] = [];

    const mergedMap = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${settingKey}))`;

      const existingRow = await tx.systemSetting.findUnique({ where: { key: settingKey } });
      let currentMap: Record<string, ExamGuideline> = {};
      if (existingRow?.value) {
        try {
          currentMap = sanitizeExamGuidelineMap(JSON.parse(existingRow.value));
        } catch {
          currentMap = {};
        }
      }

      for (const item of items) {
        const courseKey = normalizeExamCourseKey(item.courseName);
        if (item.clear) {
          delete currentMap[courseKey];
          continue;
        }
        const entry: ExamGuideline = {
          courseKey,
          courseName: item.courseName,
          natureType: item.natureType,
          examFormat: item.examFormat,
          materialScope: item.materialScope,
          equipmentNotes: item.equipmentNotes,
          updatedById: user.id,
          updatedByName,
          updatedAt: nowIso,
        };
        currentMap[courseKey] = entry;
        savedEntries.push(entry);
      }

      await tx.systemSetting.upsert({
        where: { key: settingKey },
        create: {
          key: settingKey,
          value: JSON.stringify(currentMap),
          description: `Ketentuan & batasan materi ${examType} ${prodi} Semester ${semester} Kelas ${kelas}`,
          updatedById: user.id,
        },
        update: {
          value: JSON.stringify(currentMap),
          updatedById: user.id,
        },
      });

      return currentMap;
    });

    return NextResponse.json({
      success: true,
      count: savedEntries.length,
      guideline: savedEntries[0] ?? null,
      guidelines: mergedMap,
    });
  } catch (error) {
    console.error(`[${mode === "batch" ? "POST" : "PUT"} /api/schedule/exam/guidelines]`, error);
    return NextResponse.json(
      { success: false, error: "Gagal menyimpan ketentuan ujian." },
      { status: 500 },
    );
  }
}
