"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, BookOpen, CalendarDays, ClipboardList, MessageSquare } from "lucide-react";
import { useMemo } from "react";
import { useCourses } from "@/hooks/useCourses";
import { useRole } from "@/hooks/useRole";
import { DashboardFrame } from "@/components/dashboard/DashboardFrame";
import { formatCourseCode } from "@/lib/course-code";
import { CourseMaterialSection } from "@/components/courses/CourseMaterialSection";

export default function CourseDetailPage() {
  const params = useParams();
  const { user } = useRole();
  const { courses, isLoading, isError } = useCourses();

  const rawParamId = typeof params.id === "string" ? params.id : "";
  const decodedParamId = useMemo(() => {
    try {
      return decodeURIComponent(rawParamId);
    } catch {
      return rawParamId;
    }
  }, [rawParamId]);

  const course = useMemo(() => {
    return (
      courses.find((item) => {
        if (item.id === rawParamId || item.id === decodedParamId) return true;
        try {
          return decodeURIComponent(item.id) === decodedParamId;
        } catch {
          return false;
        }
      }) ?? null
    );
  }, [courses, rawParamId, decodedParamId]);

  const prodiLabel = course?.prodi === "INFORMATIKA" ? "Informatika" : course?.prodi === "SAINS_DATA" ? "Sains Data" : course?.prodi === "INFORMATIKA_PSDKU_KEBUMEN" ? "Informatika PSDKU Kebumen" : "Program Studi";

  if (isLoading) {
    return (
      <DashboardFrame>
        <div className="space-y-6">
          <div className="h-5 w-24 animate-pulse rounded bg-slate-100 dark:bg-[#161920]" />
          <div className="rounded-2xl border border-liquid-border dark:border-white/[0.08] bg-white dark:bg-[#111318] p-6 shadow-glass">
            <div className="h-6 w-2/3 animate-pulse rounded bg-slate-100 dark:bg-[#161920]" />
            <div className="mt-3 h-4 w-1/3 animate-pulse rounded bg-slate-100 dark:bg-[#161920]" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="h-36 animate-pulse rounded-2xl bg-slate-100 dark:bg-[#161920]" />
            <div className="h-36 animate-pulse rounded-2xl bg-slate-100 dark:bg-[#161920]" />
          </div>
        </div>
      </DashboardFrame>
    );
  }

  if (isError) {
    return (
      <DashboardFrame>
        <div className="space-y-4">
          <Link href="/dashboard/courses" className="inline-flex items-center gap-2 text-sm font-medium text-liquid-text-secondary transition hover:text-liquid-accent dark:text-slate-400 dark:hover:text-blue-400">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Mata Kuliah
          </Link>

          <section className="rounded-2xl border border-red-100 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-6 text-center">
            <p className="text-sm font-semibold text-red-600 dark:text-red-400">Gagal memuat mata kuliah.</p>
            <p className="mt-1 text-xs text-red-500 dark:text-red-300">Coba refresh halaman.</p>
          </section>
        </div>
      </DashboardFrame>
    );
  }

  if (!course) {
    return (
      <DashboardFrame>
        <div className="space-y-4">
          <Link href="/dashboard/courses" className="inline-flex items-center gap-2 text-sm font-medium text-liquid-text-secondary transition hover:text-liquid-accent dark:text-slate-400 dark:hover:text-blue-400">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Mata Kuliah
          </Link>

          <section className="rounded-2xl border border-liquid-border dark:border-white/[0.08] bg-white dark:bg-[#111318] p-10 text-center shadow-glass">
            <BookOpen className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
            <p className="mt-3 text-sm font-semibold text-liquid-text dark:text-slate-100">Mata kuliah tidak ditemukan</p>
            <p className="mt-1 text-xs text-liquid-text-secondary dark:text-slate-400">Mata kuliah mungkin sudah dihapus atau tidak tersedia untuk akun kamu.</p>
          </section>
        </div>
      </DashboardFrame>
    );
  }

  const isOwnAcademicContext = user?.prodi === course.prodi && (!course.kelas || !user.kelas || course.kelas === user.kelas);
  const canEdit = user?.roles?.some((r) => ["ADMIN", "OWNER", "KETUA_ANGKATAN", "PJ_KELAS", "PJ_MATKUL"].includes(r)) || false;

  return (
    <DashboardFrame defaultTaskPreset={{ courseId: course.id, courseName: course.name }}>
      <div className="space-y-6">
        {/* Back */}
        <Link href="/dashboard/courses" className="inline-flex items-center gap-2 text-sm font-medium text-liquid-text-secondary transition hover:text-liquid-accent dark:text-slate-400 dark:hover:text-blue-400">
          <ArrowLeft className="h-4 w-4" />
          Semua Mata Kuliah
        </Link>

        {/* Header */}
        <section className="rounded-2xl border border-liquid-border dark:border-white/[0.08] bg-white dark:bg-[#111318] p-6 shadow-glass">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-liquid-accent/10 text-liquid-accent dark:bg-[#2563EB]/15 dark:text-blue-400">
                <BookOpen className="h-6 w-6" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-liquid-accent/10 px-2.5 py-1 text-[11px] font-bold text-liquid-accent dark:bg-[#2563EB]/15 dark:text-blue-400">{formatCourseCode(course.code, course.name)}</span>

                  {course.kelas && <span className="rounded-lg bg-slate-100 dark:bg-[#161920] px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">Kelas {course.kelas}</span>}
                </div>

                <h1 className="mt-3 text-xl font-bold text-liquid-text dark:text-slate-100 sm:text-2xl">{course.name}</h1>

                <p className="mt-2 text-sm text-liquid-text-secondary dark:text-slate-400">
                  {prodiLabel}
                  {course.kelas ? ` · Kelas ${course.kelas}` : ""}
                </p>
              </div>
            </div>
          </div>

          {!isOwnAcademicContext && (
            <div className="mt-5 rounded-xl border border-amber-100 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
              Mata kuliah ini berada di konteks akademik yang berbeda dari profil kamu.
            </div>
          )}
        </section>

        {/* Repository & Course Vault Section (Front & Center!) */}
        <CourseMaterialSection course={course} canEdit={canEdit} />

        {/* Workspace Quick Links */}
        <section>
          <p className="label px-1">Tugas, Jadwal & Diskusi Terkait</p>

          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Link
              href={`/dashboard/tasks?courseId=${encodeURIComponent(course.id)}`}
              className="group rounded-2xl border border-liquid-border dark:border-white/[0.08] bg-white dark:bg-[#111318] p-5 shadow-glass transition hover:-translate-y-0.5 hover:border-liquid-accent/20 dark:hover:border-[#2563EB]/50 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-liquid-accent/10 text-liquid-accent dark:bg-[#2563EB]/15 dark:text-blue-400 transition group-hover:bg-liquid-accent group-hover:text-white dark:group-hover:bg-sky-600">
                  <ClipboardList className="h-5 w-5" />
                </div>

                <span className="text-xs font-semibold text-liquid-accent dark:text-blue-400">Buka →</span>
              </div>

              <h2 className="mt-5 text-sm font-bold text-liquid-text dark:text-slate-100">Tugas Mata Kuliah</h2>
              <p className="mt-1 text-xs leading-5 text-liquid-text-secondary dark:text-slate-400">Lihat dan kelola tugas yang berkaitan dengan {course.name}.</p>
            </Link>

            <Link
              href={`/dashboard/schedule?courseId=${encodeURIComponent(course.id)}`}
              className="group rounded-2xl border border-liquid-border dark:border-white/[0.08] bg-white dark:bg-[#111318] p-5 shadow-glass transition hover:-translate-y-0.5 hover:border-liquid-accent/20 dark:hover:border-[#2563EB]/50 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-[#2563EB]/15 dark:text-blue-400 transition group-hover:bg-blue-600 group-hover:text-white dark:group-hover:bg-blue-600">
                  <CalendarDays className="h-5 w-5" />
                </div>

                <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">Buka →</span>
              </div>

              <h2 className="mt-5 text-sm font-bold text-liquid-text dark:text-slate-100">Jadwal Perkuliahan</h2>
              <p className="mt-1 text-xs leading-5 text-liquid-text-secondary dark:text-slate-400">Lihat jadwal perkuliahan mingguan untuk {course.name}.</p>
            </Link>

            <Link
              href={`/dashboard/class?tab=discussions&courseId=${encodeURIComponent(course.id)}`}
              className="group rounded-2xl border border-liquid-border dark:border-white/[0.08] bg-white dark:bg-[#111318] p-5 shadow-glass transition hover:-translate-y-0.5 hover:border-violet-500/30 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400 transition group-hover:bg-violet-600 group-hover:text-white dark:group-hover:bg-violet-600">
                  <MessageSquare className="h-5 w-5" />
                </div>

                <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">Buka →</span>
              </div>

              <h2 className="mt-5 text-sm font-bold text-liquid-text dark:text-slate-100">Forum Diskusi</h2>
              <p className="mt-1 text-xs leading-5 text-liquid-text-secondary dark:text-slate-400">Diskusi materi, tanya jawab tugas, dan koordinasi dengan teman sekelas.</p>
            </Link>
          </div>
        </section>
      </div>
    </DashboardFrame>
  );
}
