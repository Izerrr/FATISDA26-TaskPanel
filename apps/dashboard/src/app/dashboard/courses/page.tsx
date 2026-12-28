"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { BookOpen, ChevronRight, FileText, FolderGit2, HardDrive, Search, Sparkles, ClipboardList } from "lucide-react";

import { useCourses } from "@/hooks/useCourses";
import { useAgamaPreference } from "@/hooks/useAgamaPreference";
import { useRole } from "@/hooks/useRole";
import { useTasks } from "@/hooks/useTasks";
import { useGuild } from "@/components/providers/GuildProvider";
import { DashboardFrame } from "@/components/dashboard/DashboardFrame";
import { formatCourseCode } from "@/lib/course-code";
import { matchesAgamaFilter } from "@/lib/schedule/constants";
import type { Course } from "@/types";

interface VaultSummaryItem {
  courseId?: string | null;
  courseName: string;
  driveUrl?: string | null;
  modulUrl?: string | null;
  silabusUrl?: string | null;
}

const vaultFetcher = (url: string) =>
  fetch(url, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { vaults: [] }))
    .catch(() => ({ vaults: [] }));

export default function CoursesPage() {
  const { courses, isLoading, isError } = useCourses();
  const [prefAgama] = useAgamaPreference();
  const { user, roles } = useRole();
  const { selectedGuild } = useGuild();
  const { tasks } = useTasks(selectedGuild);
  const { data: vaultData } = useSWR<{ vaults?: VaultSummaryItem[] }>("/api/vault", vaultFetcher);
  const [search, setSearch] = useState("");

  const canManageVault = useMemo(() => {
    return roles.some((r) => ["ADMIN", "OWNER", "PJ_KELAS", "PJ_MATKUL", "KETUA_ANGKATAN"].includes(r));
  }, [roles]);

  const vaultMap = useMemo(() => {
    const map = new Map<string, VaultSummaryItem>();
    for (const v of vaultData?.vaults ?? []) {
      if (v.courseId && !map.has(v.courseId)) map.set(v.courseId, v);
      const nameKey = v.courseName.trim().toLowerCase();
      if (!map.has(nameKey)) map.set(nameKey, v);
    }
    return map;
  }, [vaultData?.vaults]);

  const filteredCourses = useMemo(() => {
    const agamaFiltered =
      prefAgama === "all" || prefAgama === "semua"
        ? courses
        : courses.filter((course: Course) => matchesAgamaFilter(course.name, prefAgama));
    const query = search.trim().toLowerCase();

    if (!query) {
      return agamaFiltered;
    }

    return agamaFiltered.filter((course: Course) => course.name.toLowerCase().includes(query) || course.code.toLowerCase().includes(query));
  }, [courses, search, prefAgama]);

  return (
    <DashboardFrame>
      <div className="space-y-6">
        {/* Header */}
        <section>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-blue-400">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">Mata Kuliah & Course Vault</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">Pusat modul praktikum, materi Google Drive, dan silabus RPS per mata kuliah.</p>
            </div>
          </div>

          {user?.prodi && (
            <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              {user.prodi === "INFORMATIKA" ? "Informatika" : user.prodi === "SAINS_DATA" ? "Sains Data" : "Informatika PSDKU Kebumen"}
              {user.kelas ? ` · Kelas ${user.kelas}` : ""}
            </p>
          )}
        </section>

        {/* PJ & Admin Shortcut Banner */}
        {canManageVault && (
          <div className="flex flex-col gap-3 rounded-2xl border border-blue-300/80 dark:border-[#2563EB]/30 bg-blue-50/70 dark:bg-[#2563EB]/15 p-4 sm:flex-row sm:items-center sm:justify-between shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-white shadow-sm">
                <FolderGit2 className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Panel Pengelola: Anda memiliki akses Penanggung Jawab (PJ) / Admin</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">Kelola tautan Google Drive materi, modul praktikum, dan silabus RPS melalui CMS Vault.</p>
              </div>
            </div>
            <Link href="/dashboard/vault-cms" className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] hover:bg-sky-500 text-white px-3.5 py-2 text-xs font-semibold shadow-sm transition shrink-0">
              <span>Buka CMS Vault</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {/* Vault Feature Banner */}
        <div className="flex flex-col gap-3 rounded-2xl border border-blue-200/80 bg-gradient-to-r from-sky-50/90 via-indigo-50/50 to-white dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 dark:border-white/[0.08] p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-sky-600 to-indigo-600 text-white shadow-sm">
              <FolderGit2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Course Vault Terintegrasi</p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">Klik kartu mata kuliah untuk membuka folder Google Drive materi, modul praktikum lab, dan silabus RPS.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/95 dark:bg-[#161920] px-2.5 py-1 shadow-sm border border-blue-100 dark:border-white/10 text-blue-600 dark:text-blue-400">
              <HardDrive className="h-3.5 w-3.5" /> Drive
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/95 dark:bg-[#161920] px-2.5 py-1 shadow-sm border border-purple-100 dark:border-white/10 text-purple-600 dark:text-purple-400">
              <FolderGit2 className="h-3.5 w-3.5" /> Modul
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/95 dark:bg-[#161920] px-2.5 py-1 shadow-sm border border-emerald-100 dark:border-white/10 text-emerald-600 dark:text-emerald-400">
              <FileText className="h-3.5 w-3.5" /> RPS
            </span>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <label htmlFor="courses-search" className="sr-only">
            Cari mata kuliah atau kode matkul
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="courses-search"
            name="coursesSearch"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari mata kuliah atau kode matkul..."
            className="w-full rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111318] py-3 pl-10 pr-4 text-sm text-slate-800 dark:text-slate-100 outline-none transition focus:border-[#2563EB] shadow-sm placeholder:text-slate-400"
          />
        </div>

        {/* Balanced Responsive Grid (3 Columns on Desktop, 2 on Tablet, 1 on Mobile) */}
        <section>
          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-100 dark:bg-[#161920]" />
              ))}
            </div>
          ) : isError ? (
            <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-6 text-sm text-red-600 dark:text-red-400 text-center">Gagal memuat mata kuliah.</div>
          ) : filteredCourses.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111318] p-10 text-center">
              <BookOpen className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">Mata kuliah tidak ditemukan</p>
              <p className="mt-1 text-xs text-slate-400">Belum ada data mata kuliah yang sesuai dengan kata kunci pencarian.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCourses.map((course: Course) => {
                const courseTasks = tasks.filter((t) => t.courseId === course.id);
                const doneTasks = courseTasks.filter((t) => t.status === "DONE");
                const progressPercent = courseTasks.length > 0 ? Math.round((doneTasks.length / courseTasks.length) * 100) : null;

                return (
                  <Link
                    key={course.id}
                    href={`/dashboard/courses/${encodeURIComponent(course.id)}`}
                    className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#111318] p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-blue-400/50 hover:shadow-md hover:ring-2 hover:ring-[#2563EB]/10"
                  >
                    <div>
                      {/* Top Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB]/10 text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-blue-400 transition-colors group-hover:bg-[#1D4ED8] group-hover:text-white">
                            <BookOpen className="h-4 w-4" />
                          </div>

                          <span className="rounded-lg border border-slate-200/60 dark:border-white/[0.08] bg-slate-100 dark:bg-[#161920] px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-300">{formatCourseCode(course.code, course.name)}</span>

                          {course.kelas && <span className="rounded-lg border border-blue-200/50 dark:border-[#2563EB]/25 bg-blue-50 dark:bg-[#2563EB]/15 px-2.5 py-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400">Kelas {course.kelas}</span>}
                        </div>

                        <div className="flex items-center gap-0.5 text-[11px] font-semibold text-[#1D4ED8] dark:text-blue-400 opacity-80 group-hover:opacity-100 transition-opacity">
                          <span>Buka</span>
                          <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </div>
                      </div>

                      {/* Title */}
                      <div className="mt-3.5 mb-3">
                        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 transition-colors group-hover:text-[#1D4ED8] dark:group-hover:text-blue-400 line-clamp-2 leading-snug">{course.name}</h3>
                      </div>

                      {/* Task Progress Bar */}
                      <div className="mb-4">
                        {progressPercent !== null ? (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-slate-600 dark:text-slate-300">
                                {progressPercent === 100 ? "Semua tugas selesai ✓" : "Progress Tugas"}
                              </span>
                              <span className="font-bold text-slate-700 dark:text-slate-200">
                                {doneTasks.length}/{courseTasks.length} ({progressPercent}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#161920] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  progressPercent === 100
                                    ? "bg-emerald-500"
                                    : progressPercent >= 50
                                    ? "bg-[#2563EB]"
                                    : "bg-amber-500"
                                }`}
                                style={{ width: `${progressPercent}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            <ClipboardList className="h-3 w-3" />
                            <span>Belum ada tugas</span>
                          </div>
                        )}
                      </div>
                    </div>

                  {/* Bottom Vault Resources Footer (real availability) */}
                  {(() => {
                    const v = vaultMap.get(course.id) ?? vaultMap.get(course.name.trim().toLowerCase());
                    const hasDrive = Boolean(v?.driveUrl);
                    const hasModul = Boolean(v?.modulUrl);
                    const hasRps = Boolean(v?.silabusUrl);
                    const badgeBase = "inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold";
                    const emptyBadge = "border-dashed border-slate-200 bg-transparent text-slate-400 dark:border-white/10 dark:text-slate-500";
                    return (
                      <div className="flex items-center justify-between border-t border-slate-100 dark:border-white/[0.08] pt-3 text-[11px] gap-2 flex-wrap">
                        <span className="text-[11px] font-medium text-slate-400 shrink-0">Vault:</span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`${badgeBase} ${hasDrive ? "border-blue-200/50 dark:border-[#2563EB]/25 bg-blue-50/80 dark:bg-[#2563EB]/15 text-blue-600 dark:text-blue-400" : emptyBadge}`}>
                            <HardDrive className="h-3 w-3" /> Drive
                          </span>
                          <span className={`${badgeBase} ${hasModul ? "border-purple-200/50 dark:border-purple-900/40 bg-purple-50/80 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400" : emptyBadge}`}>
                            <FolderGit2 className="h-3 w-3" /> Modul
                          </span>
                          <span className={`${badgeBase} ${hasRps ? "border-emerald-200/50 dark:border-emerald-900/40 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400" : emptyBadge}`}>
                            <FileText className="h-3 w-3" /> RPS
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </Link>
              );
            })}
          </div>
          )}
        </section>
      </div>
    </DashboardFrame>
  );
}
