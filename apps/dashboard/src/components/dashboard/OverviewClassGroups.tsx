"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, UserCheck, Users } from "lucide-react";
import type { ParsedClassTab, StudentTeamAssignment } from "@/lib/groups/parse-groups";
import type { Kelas, Prodi } from "@/types";

interface GroupsSummaryResponse {
  success: boolean;
  configured?: boolean;
  prodi?: Prodi;
  kelas?: Kelas;
  semester?: number;
  data?: {
    documentTitle: string;
    totalStudentsInClass: number;
    tabs: ParsedClassTab[];
  };
  myAssignments?: StudentTeamAssignment[];
}

export function OverviewClassGroups() {
  const [summary, setSummary] = useState<GroupsSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAllMobile, setShowAllMobile] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/groups")
      .then((res) => res.json())
      .then((json: GroupsSummaryResponse) => {
        if (active && json.success) {
          setSummary(json);
        }
      })
      .catch(() => {
        // Silent fallback on overview widget
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading || !summary?.configured || !summary.data) {
    return null;
  }

  const groupTabs = summary.data.tabs.filter((t) => t.kind === "groups");
  const myAssignments = summary.myAssignments ?? [];
  const mobileLimit = 4;
  const hasMoreOnMobile = myAssignments.length > mobileLimit;

  return (
    <section className="w-full max-w-full min-w-0 rounded-2xl border border-liquid-border bg-white p-4 shadow-glass dark:border-white/[0.08] dark:bg-[#111318] sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-liquid-accent/10 text-liquid-accent dark:bg-[#2563EB]/15 dark:text-blue-400">
            {myAssignments.length > 0 ? <UserCheck className="h-5 w-5" /> : <Users className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-sm font-bold text-liquid-text dark:text-slate-100">
                {myAssignments.length > 0
                  ? `Kelompok Kuliah Saya (Kelas ${summary.kelas})`
                  : `Ruang Kelas ${summary.kelas} · ${summary.data.documentTitle}`}
              </h2>
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-liquid-accent dark:bg-[#2563EB]/15 dark:text-blue-300">
                Semester {summary.semester}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-liquid-text-secondary dark:text-slate-400">
              {myAssignments.length > 0
                ? `Terdaftar di ${myAssignments.length} pembagian kelompok mata kuliah`
                : `${summary.data.totalStudentsInClass} mahasiswa · ${groupTabs.length} mata kuliah dengan pembagian kelompok`}
            </p>
          </div>
        </div>

        <Link
          href="/dashboard/class"
          className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-xl bg-liquid-accent px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-liquid-accent-hover active:scale-95"
        >
          Buka Ruang Kelas
        </Link>
      </div>

      {/* Pills for student's assigned teams or available course tabs */}
      <div className="mt-3.5 border-t border-slate-100 pt-3 dark:border-white/[0.08]">
        {myAssignments.length > 0 ? (
          <>
            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
              {myAssignments.map((assign, idx) => (
                <Link
                  key={`${assign.tabGid}-${assign.teamName}`}
                  href={`/dashboard/class?tab=${encodeURIComponent(assign.tabGid)}`}
                  className={`flex items-center justify-between gap-2 rounded-xl border border-blue-200/70 bg-blue-50/50 px-3 py-2 text-xs font-medium text-slate-800 transition hover:border-liquid-accent/50 hover:bg-blue-50 dark:border-white/[0.08] dark:bg-[#161920] dark:text-slate-200 dark:hover:border-[#2563EB]/40 dark:hover:bg-[#1B1F27] sm:inline-flex sm:justify-start sm:py-1.5 ${
                    !showAllMobile && idx >= mobileLimit ? "hidden sm:inline-flex" : ""
                  }`}
                >
                  <span className="min-w-0 truncate text-slate-500 dark:text-slate-400">
                    {assign.tabName}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <strong className="font-bold text-liquid-accent dark:text-blue-300">
                      {assign.teamName}
                    </strong>
                    {assign.role === "Ketua" && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        Ketua
                      </span>
                    )}
                  </span>
                </Link>
              ))}
            </div>

            {hasMoreOnMobile && (
              <button
                type="button"
                onClick={() => setShowAllMobile((v) => !v)}
                className="mt-2.5 flex w-full items-center justify-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#161920] dark:text-slate-300 dark:hover:bg-[#1B1F27] sm:hidden"
              >
                <span>
                  {showAllMobile ? "Tampilkan Lebih Sedikit" : `Lihat Semua Kelompok (${myAssignments.length})`}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${showAllMobile ? "rotate-180" : ""}`}
                />
              </button>
            )}
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            {groupTabs.map((tab) => (
              <Link
                key={tab.gid}
                href="/dashboard/class"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#161920] dark:text-slate-300 dark:hover:bg-[#1B1F27]"
              >
                <span className="font-semibold">{tab.name}</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">({tab.teams.length} Tim)</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
