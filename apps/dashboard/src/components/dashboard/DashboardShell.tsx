"use client";

import { useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";

import { useGuild } from "@/components/providers/GuildProvider";
import { useRole } from "@/hooks/useRole";
import { useTasks } from "@/hooks/useTasks";
import { useCourses } from "@/hooks/useCourses";
import { useSchedule } from "@/hooks/useSchedule";

import { DashboardFrame } from "@/components/dashboard/DashboardFrame";
import { Overview } from "@/components/dashboard/Overview";
import { KanbanBoard } from "@/components/kanban/KanbanBoard";
import { AnnouncementToast } from "@/components/dashboard/AnnouncementToast";
import { useAgamaPreference } from "@/hooks/useAgamaPreference";
import { useSessionManager } from "@/components/providers/SessionManager";
import { SlidersHorizontal, Link2, CheckCircle2 } from "lucide-react";
import { useSearchParams } from "next/navigation";

import type { Course } from "@/types";

const NewTaskModal = dynamic(
  () => import("@/components/kanban/NewTaskModal").then((m) => m.NewTaskModal),
  { ssr: false }
);
const ClassSelectorModal = dynamic(
  () => import("@/components/dashboard/ClassSelectorModal").then((m) => m.ClassSelectorModal),
  { ssr: false }
);
const AccountLinkingModal = dynamic(
  () => import("@/components/dashboard/AccountLinkingModal").then((m) => m.AccountLinkingModal),
  { ssr: false }
);

export function DashboardShell() {
  const { selectedGuild } = useGuild();

  const { roles, user, isGoogle } = useRole();

  const { courses, isLoading: coursesLoading } = useCourses();

  const { tasks, isLoading: tasksLoading, isError: tasksError, mutate } = useTasks(selectedGuild);

  const { schedules, isLoading: schedulesLoading, isError: schedulesError, mutate: mutateSchedules } = useSchedule();

  const [search, setSearch] = useState("");

  const searchParams = useSearchParams();
  const linkedSuccess = searchParams.get("linked");

  const [createOpen, setCreateOpen] = useState(false);
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [linkingModalOpen, setLinkingModalOpen] = useState(false);
  const [agamaPref] = useAgamaPreference();
  const { triggerSync } = useSessionManager();
  const greetingCardRef = useRef<HTMLDivElement>(null);

  function handleGreetingPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = greetingCardRef.current;
    if (!el || e.pointerType !== "mouse") return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${((e.clientX - rect.left) / rect.width) * 100}%`);
    el.style.setProperty("--my", `${((e.clientY - rect.top) / rect.height) * 100}%`);
  }

  const visibleTasks = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return tasks;
    }

    return tasks.filter((task) => [task.title, task.description ?? "", task.course?.name ?? ""].join(" ").toLowerCase().includes(query));
  }, [tasks, search]);

  return (
    <DashboardFrame onNewTask={() => setCreateOpen(true)}>
      <section>
        <div
          ref={greetingCardRef}
          onPointerMove={handleGreetingPointerMove}
          className="greeting-card relative overflow-hidden rounded-2xl border border-liquid-border bg-white p-4 shadow-glass dark:border-white/[0.08] dark:bg-[#111318] sm:p-5"
        >
          {/* Option 4 Ambient: Cobalt Silk Wave + 6 Bokeh Dust + Zero-Rerender Pointer Spotlight */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <svg viewBox="0 0 1200 180" preserveAspectRatio="none" className="greeting-silk-a absolute inset-0 h-full w-full">
              <defs>
                <linearGradient id="gr-silk-1" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#2563EB" stopOpacity="0" />
                  <stop offset="48%" stopColor="#2563EB" stopOpacity="0.16" />
                  <stop offset="80%" stopColor="#60A5FA" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M 260 180 C 480 128, 720 156, 930 78 C 1040 38, 1130 56, 1260 22 L 1260 180 Z" fill="url(#gr-silk-1)" />
            </svg>
            <svg viewBox="0 0 1200 180" preserveAspectRatio="none" className="greeting-silk-b absolute inset-0 h-full w-full">
              <defs>
                <linearGradient id="gr-silk-2" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="15%" stopColor="#1D4ED8" stopOpacity="0" />
                  <stop offset="62%" stopColor="#3B82F6" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.18" />
                </linearGradient>
                <linearGradient id="gr-silk-rim" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="12%" stopColor="#60A5FA" stopOpacity="0" />
                  <stop offset="62%" stopColor="#60A5FA" stopOpacity="0.34" />
                  <stop offset="92%" stopColor="#BFDBFE" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M 380 180 C 620 150, 820 105, 1020 118 C 1120 124, 1180 86, 1260 72 L 1260 180 Z" fill="url(#gr-silk-2)" />
              <path d="M 280 176 C 500 126, 730 154, 940 78 C 1050 38, 1140 56, 1260 24" fill="none" stroke="url(#gr-silk-rim)" strokeWidth="1.4" />
            </svg>

            {/* Minimal bokeh orbs */}
            <div className="greeting-bokeh absolute -top-4 right-24 h-16 w-16 rounded-full bg-[#2563EB]/[0.09] dark:bg-[#3B82F6]/[0.14]" />
            <div className="greeting-bokeh absolute bottom-1 right-6 h-12 w-12 rounded-full bg-[#1D4ED8]/[0.07] dark:bg-[#93C5FD]/[0.09]" style={{ animationDelay: "-3s" }} />

            {/* 6 subtle floating dust particles on right side */}
            <span className="greeting-dust absolute left-[72%] top-[62%] h-[3px] w-[3px] rounded-full bg-[#2563EB] dark:bg-[#93C5FD]" />
            <span className="greeting-dust absolute left-[80%] top-[38%] h-[2.5px] w-[2.5px] rounded-full bg-[#2563EB] dark:bg-[#93C5FD]" style={{ animationDelay: "-1.4s" }} />
            <span className="greeting-dust absolute left-[88%] top-[70%] h-[3px] w-[3px] rounded-full bg-[#2563EB] dark:bg-[#93C5FD]" style={{ animationDelay: "-2.8s" }} />
            <span className="greeting-dust absolute left-[64%] top-[48%] h-[2px] w-[2px] rounded-full bg-[#2563EB] dark:bg-[#93C5FD]" style={{ animationDelay: "-0.9s" }} />
            <span className="greeting-dust absolute left-[93%] top-[52%] h-[2.5px] w-[2.5px] rounded-full bg-[#2563EB] dark:bg-[#93C5FD]" style={{ animationDelay: "-4.1s" }} />
            <span className="greeting-dust absolute left-[76%] top-[78%] h-[2px] w-[2px] rounded-full bg-[#2563EB] dark:bg-[#93C5FD]" style={{ animationDelay: "-2.1s" }} />

            {/* Interactive desktop pointer spotlight (zero React re-renders) */}
            <div className="greeting-spotlight pointer-events-none absolute inset-0" />
          </div>
          <div className="relative z-10">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
              <h1 className="text-2xl font-bold tracking-tight text-liquid-text dark:text-slate-100">Halo, {user?.name || user?.username || "Mahasiswa"}!</h1>
              <p className="text-xs font-medium text-liquid-text-secondary dark:text-slate-400">Semester Aktif: {user?.semester ?? 1}</p>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-liquid-text-secondary dark:text-slate-400">
            {user?.prodi === "INFORMATIKA" ? "Informatika" : user?.prodi === "SAINS_DATA" ? "Sains Data" : user?.prodi === "INFORMATIKA_PSDKU_KEBUMEN" ? "Informatika PSDKU Kebumen" : "Prodi belum ditentukan"}
          </span>

          {user?.kelas && (
            <>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-sm font-medium text-liquid-text-secondary dark:text-slate-400">Kelas {user.kelas}</span>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-sm font-medium text-liquid-text-secondary dark:text-slate-400 capitalize">
                Agama {agamaPref === "semua" ? "Semua" : agamaPref === "katholik" ? "Katolik" : agamaPref === "budha" ? "Buddha" : agamaPref}
              </span>
            </>
          )}

          <button
            type="button"
            onClick={() => setClassModalOpen(true)}
            className="inline-flex min-h-[32px] sm:min-h-0 items-center gap-1 rounded-full border border-blue-200/80 bg-blue-50/70 px-2.5 py-1 sm:py-0.5 text-[10px] font-semibold text-liquid-accent hover:bg-blue-100 hover:border-blue-300 dark:border-[#2563EB]/30 dark:bg-[#2563EB]/15 dark:text-blue-300 dark:hover:bg-blue-900/50 transition-colors"
          >
            <SlidersHorizontal className="h-2.5 w-2.5 text-liquid-accent dark:text-blue-400" />
            <span>{user?.kelas ? "Ubah Kelas" : "Pilih Kelas"}</span>
          </button>

          {/* Tombol Tautkan Akun Discord / Google */}
          <button
            type="button"
            onClick={() => setLinkingModalOpen(true)}
            className="inline-flex min-h-[32px] sm:min-h-0 items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/70 px-2.5 py-1 sm:py-0.5 text-[10px] font-semibold text-liquid-accent hover:bg-blue-100 hover:border-blue-300 dark:border-[#2563EB]/30 dark:bg-[#2563EB]/15 dark:text-blue-300 dark:hover:bg-blue-900/50 transition-colors"
            title="Kelola sambungan akun Discord dan Google UNS"
          >
            <Link2 className="h-2.5 w-2.5 text-liquid-accent dark:text-blue-400" />
            <span>
              {user?.email && (user?.discordId || !user?.id.startsWith("google_"))
                ? "Akun Terhubung"
                : user?.email
                ? "Tautkan Discord"
                : "Tautkan Google UNS"}
            </span>
          </button>

          {roles.map((role) => {
            const roleText = role === "ADMIN" ? "Administrator" : role === "PJ_KELAS" ? "PJ Kelas" : role === "PJ_MATKUL" ? "PJ Mata Kuliah" : null;

            if (!roleText) {
              return null;
            }

            return (
              <span key={String(role)} className="rounded-full bg-liquid-accent/10 px-2.5 py-0.5 text-[10px] font-semibold text-liquid-accent dark:bg-blue-500/20 dark:text-blue-300">
                {roleText}
              </span>
            );
          })}
            </div>
          </div>
        </div>

        {linkedSuccess && (
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/40 p-3.5 animate-in fade-in duration-200">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                Akun berhasil ditautkan! Data tugas personal, jadwal, dan peran kamu sekarang otomatis tersinkronisasi.
              </span>
            </div>
          </div>
        )}

        {isGoogle && (!user?.prodi || !user?.kelas) && (
          <div className="mt-4 rounded-2xl border border-blue-200 dark:border-[#2563EB]/25 bg-blue-50/80 dark:bg-[#2563EB]/15 p-4 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-blue-900 dark:text-blue-200">
                  Lengkapi Kelas &amp; Program Studi
                </p>
                <p className="text-[11px] text-[#1D4ED8] dark:text-blue-300 leading-relaxed">
                  Kamu masuk dengan Akun Google UNS. Pilih prodi dan kelas kamu agar jadwal kuliah dan daftar tugas kelas dapat ditampilkan dengan benar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClassModalOpen(true)}
                className="inline-flex items-center justify-center rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#1E40AF] active:scale-95 shrink-0"
              >
                Pilih Kelas
              </button>
            </div>
          </div>
        )}
      </section>

      <AnnouncementToast user={user} />

      {tasksLoading || coursesLoading || schedulesLoading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-100 dark:border-white/[0.08] bg-white dark:bg-[#111318] p-5 shadow-sm" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="h-72 animate-pulse rounded-2xl border border-slate-100 dark:border-white/[0.08] bg-white dark:bg-[#111318] p-6 shadow-sm lg:col-span-2" />
            <div className="h-72 animate-pulse rounded-2xl border border-slate-100 dark:border-white/[0.08] bg-white dark:bg-[#111318] p-6 shadow-sm" />
          </div>
        </div>
      ) : tasksError ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-red-200 dark:border-red-900/50 bg-white dark:bg-[#111318] p-6 shadow-glass sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-liquid-text dark:text-slate-100">Gagal memuat tugas</h2>
            <p className="mt-1 text-sm text-liquid-text-secondary dark:text-slate-400">Periksa koneksi internet lalu coba muat ulang.</p>
          </div>
          <button
            type="button"
            onClick={() => void mutate()}
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
          >
            Coba Lagi
          </button>
        </div>
      ) : schedulesError ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-[#111318] p-4 shadow-glass sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h2 className="text-sm font-bold text-liquid-text dark:text-slate-100">Jadwal belum tersedia</h2>
              <p className="mt-0.5 text-xs text-liquid-text-secondary dark:text-slate-400">Data tugas tetap tersedia, tetapi jadwal belum dapat dimuat.</p>
            </div>
            <button
              type="button"
              onClick={() => void mutateSchedules()}
              className="inline-flex shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
            >
              Muat Ulang Jadwal
            </button>
          </div>

          <Overview
            tasks={tasks}
            schedules={[]}
            courses={courses}
            roles={roles.map((r) => String(r))}
            userId={user?.id}
            user={user}
            onTaskMutate={() => void mutate()}
            taskBoardSlot={
              <section
                id="tasks"
                className="rounded-2xl border border-liquid-border bg-white/80 p-4 shadow-glass backdrop-blur-md dark:border-white/[0.08] dark:bg-[#111318]/90 sm:p-5"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-bold text-liquid-text dark:text-slate-100">Papan Tugas</h2>
                    <p className="mt-1 text-xs text-liquid-text-secondary dark:text-slate-400">
                      Seret tugas untuk memperbarui status pengerjaan.
                    </p>
                  </div>

                  <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-[#161920] dark:text-slate-300">
                    {visibleTasks.length} tugas
                  </span>
                </div>

                <KanbanBoard tasks={visibleTasks} onMutated={() => void mutate()} />
              </section>
            }
          />
        </div>
      ) : (
        <Overview
          tasks={tasks}
          schedules={schedules}
          courses={courses}
          roles={roles.map((r) => String(r))}
          userId={user?.id}
          user={user}
          onTaskMutate={() => void mutate()}
          taskBoardSlot={
            <section
              id="tasks"
              className="rounded-2xl border border-liquid-border bg-white/80 p-4 shadow-glass backdrop-blur-md dark:border-white/[0.08] dark:bg-[#111318]/90 sm:p-5"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-bold text-liquid-text dark:text-slate-100">Papan Tugas</h2>
                  <p className="mt-1 text-xs text-liquid-text-secondary dark:text-slate-400">
                    Seret tugas untuk memperbarui status pengerjaan.
                  </p>
                </div>

                <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-[#161920] dark:text-slate-300">
                  {visibleTasks.length} tugas
                </span>
              </div>

              <KanbanBoard tasks={visibleTasks} onMutated={() => void mutate()} />
            </section>
          }
        />
      )}

      {createOpen && (
        <NewTaskModal open={createOpen} guildId={selectedGuild || ""} courses={courses} roles={roles.map((role) => String(role))} user={user} userId={user?.id} onClose={() => setCreateOpen(false)} onCreated={() => void mutate()} />
      )}

      {classModalOpen && (
        <ClassSelectorModal
          open={classModalOpen}
          initialProdi={user?.prodi}
          initialKelas={user?.kelas}
          initialSemester={user?.semester}
          onClose={() => setClassModalOpen(false)}
          onSaved={() => {
            void triggerSync("Menyegarkan data kelas...", true);
          }}
        />
      )}

      {linkingModalOpen && (
        <AccountLinkingModal
          open={linkingModalOpen}
          user={user}
          onClose={() => setLinkingModalOpen(false)}
        />
      )}
    </DashboardFrame>
  );
}

export default DashboardShell;
