import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseSemesterParam } from "@/lib/semester";
import { hasSuperManagerRole } from "@/lib/task-access";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Sesi login diperlukan." },
        { status: 401 },
      );
    }

    const admin = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, roles: true },
    });

    if (!admin || !hasSuperManagerRole(admin.roles)) {
      return NextResponse.json(
        { success: false, error: "Akses ditolak. Hanya Admin/Owner yang dapat menjalankan rollover semester." },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Payload tidak valid." }, { status: 400 });
    }

    const fromSemester = parseSemesterParam(body.fromSemester);
    const toSemester = parseSemesterParam(body.toSemester);
    const dryRun = Boolean(body.dryRun);

    if (fromSemester === null || toSemester === null) {
      return NextResponse.json(
        { success: false, error: "fromSemester dan toSemester harus angka 1 sampai 8." },
        { status: 400 },
      );
    }

    if (fromSemester === toSemester) {
      return NextResponse.json(
        { success: false, error: "Semester asal dan tujuan tidak boleh sama." },
        { status: 400 },
      );
    }

    const matchedUsers = await prisma.user.count({
      where: { semester: fromSemester },
    });

    if (dryRun) {
      return NextResponse.json({
        success: true,
        dryRun: true,
        fromSemester,
        toSemester,
        affectedCount: matchedUsers,
      });
    }

    const updated = await prisma.user.updateMany({
      where: { semester: fromSemester },
      data: { semester: toSemester },
    });

    return NextResponse.json({
      success: true,
      dryRun: false,
      fromSemester,
      toSemester,
      affectedCount: updated.count,
      message: `${updated.count} akun mahasiswa berhasil dipindahkan dari Semester ${fromSemester} ke Semester ${toSemester}.`,
    });
  } catch (error) {
    console.error("[POST /api/admin/semester-rollover]", error);
    return NextResponse.json(
      { success: false, error: "Gagal menjalankan rollover semester." },
      { status: 500 },
    );
  }
}
