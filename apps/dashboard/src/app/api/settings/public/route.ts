import { NextResponse } from "next/server";
import { getExamModeSetting } from "@/lib/settings";
import { getActiveSemesterSetting } from "@/lib/semester";

export const dynamic = "force-dynamic";

export async function GET() {
  const [examMode, academicSemester] = await Promise.all([
    getExamModeSetting(),
    getActiveSemesterSetting(),
  ]);
  return NextResponse.json({
    success: true,
    examMode,
    activeSemester: academicSemester.activeSemester,
    periodLabel: academicSemester.periodLabel,
  });
}

