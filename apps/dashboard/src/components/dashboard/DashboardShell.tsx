"use client";

import { useMemo, useRef, useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";

import { useGuild } from "@/components/providers/GuildProvider";
import { useSemester } from "@/components/providers/SemesterProvider";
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
  const {
    activeSemester,
    defaultSemester,
    viewingSemester,
    isArchiveView,
    setViewingSemester,
    resetToDefaultSemester,
  } = useSemester();

  const { roles, user, isGoogle } = useRole();

  const { courses, isLoading: coursesLoading } = useCourses(viewingSemester);

  const { tasks, isLoading: tasksLoading, isError: tasksError, mutate } = useTasks(selectedGuild, true, viewingSemester);

  const { schedules, isLoading: schedulesLoading, isError: schedulesError, mutate: mutateSchedules } = useSchedule({
    semester: viewingSemester,
  });

  const [settingDefaultSem, setSettingDefaultSem] = useState(false);

  async function handleSetDefaultSemester(sem: number) {
    setSettingDefaultSem(true);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ semester: sem }),
      });
      if (res.ok) {
        resetToDefaultSemester();
        await triggerSync(`Semester default diubah ke Semester ${sem}...`, true);
      }
    } finally {
      setSettingDefaultSem(false);
    }
  }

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

  const greetingPixels = useMemo(() => {
    const out: Array<{ x: number; y: number; delay: string; minOp: number; maxOp: number }> = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 13; c++) {
        const score = c * 0.85 + (4 - Math.abs(r - 3.5)) * 0.65;
        if (score < 6.0) continue;
        if ((c * 3 + r * 5) % 3 === 0 && score < 9.8) continue;
        const intensity = Math.min(1, (score - 5.5) / 6.0);
        out.push({
          x: 6 + c * 11,
          y: 8 + r * 11,
          delay: `${-((c * 0.35 + r * 0.28) % 7.6).toFixed(2)}s`,
          minOp: Number((0.05 + 0.08 * intensity).toFixed(2)),
          maxOp: Number((0.12 + 0.2 * intensity).toFixed(2)),
        });
      }
    }
    return out;
  }, []);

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
          {/* Calm Ambient: Dot Matrix Fade + Halftone Pixel Cluster + Login Curve Echo + Pointer Spotlight */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {/* Soft dot matrix fading away behind the greeting title */}
            <div className="greeting-dot-matrix absolute inset-0 opacity-85 dark:opacity-75" />

            {/* Subtle flowing curve echoing the login page */}
            <svg viewBox="0 0 1200 180" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              <defs>
                <linearGradient id="gr-curve-fade" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="28%" stopColor="#2563EB" stopOpacity="0" />
                  <stop offset="68%" stopColor="#2563EB" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.28" />
                </linearGradient>
              </defs>
              <path
                d="M 320 176 C 540 132, 760 152, 980 76 C 1075 44, 1148 56, 1220 34"
                fill="none"
                stroke="url(#gr-curve-fade)"
                strokeWidth="1.25"
              />
              <path
                d="M 320 176 C 540 132, 760 152, 980 76 C 1075 44, 1148 56, 1220 34"
                fill="none"
                stroke="#60A5FA"
                strokeOpacity="0.42"
                strokeWidth="1.5"
                strokeLinecap="round"
                pathLength="1000"
                className="greeting-curve-pulse"
              />
            </svg>

            {/* Right-edge halftone pixel cluster (echoing PixelTaskPanelMark) */}
            <svg
              viewBox="0 0 154 98"
              className="absolute right-1 top-1/2 hidden h-[92%] w-auto -translate-y-1/2 text-[#2563EB] dark:text-[#60A5FA] sm:block"
              fill="currentColor"
            >
              {greetingPixels.map((p, idx) => (
                <rect
                  key={idx}
                  x={p.x}
                  y={p.y}
                  width="6"
                  height="6"
                  rx="1.4"
                  className="greeting-pixel-cell"
                  style={
                    {
                      animationDelay: p.delay,
                      "--p-min": p.minOp,
                      "--p-max": p.maxOp,
                    } as CSSProperties
                  }
                />
              ))}
            </svg>

            {/* Interactive desktop pointer spotlight (zero React re-renders) */}
            <div className="greeting-spotlight pointer-events-none absolute inset-0" />
          </div>
          <div className="relative z-10">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h1 className="text-2xl font-bold tracking-tight text-liquid-text dark:text-slate-100">Halo, {user?.name || user?.username || "Mahasiswa"}!</h1>
              <div className="flex flex-wrap items-center gap-1.5">
                <label htmlFor="greeting-semester-select" className="text-[11px] font-medium text-liquid-text-secondary dark:text-slate-400">
                  Semester:
                </label>
                <select
                  id="greeting-semester-select"
                  value={viewingSemester}
                  onChange={(e) => setViewingSemester(Number(e.target.value))}
                  className="rounded-xl border border-slate-200/90 bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-sm outline-none transition hover:border-[#2563EB]/50 focus:border-[#2563EB] dark:border-white/10 dark:bg-[#161920] dark:text-slate-100"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s} className="bg-white text-slate-800 dark:bg-[#161920] dark:text-slate-100">
                      Smt {s}
                      {s === defaultSemester ? " (Default)" : s === activeSemester ? " (Aktif)" : s < defaultSemester ? " (Arsip)" : ""}
                    </option>
                  ))}
                </select>
              </div>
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

        {isArchiveView && (
          <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-blue-200/80 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900 dark:border-[#2563EB]/30 dark:bg-[#2563EB]/15 dark:text-blue-200 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Sedang melihat konteks <strong>Semester {viewingSemester}</strong>{" "}
              {viewingSemester < defaultSemester ? "(arsip)" : "(berbeda dari default akunmu)"}.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={settingDefaultSem}
                onClick={() => void handleSetDefaultSemester(viewingSemester)}
                className="rounded-lg border border-blue-300/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] transition hover:bg-blue-50 disabled:opacity-50 dark:border-white/15 dark:bg-[#161920] dark:text-blue-300 dark:hover:bg-[#1B1F27]"
              >
                {settingDefaultSem ? "Menyimpan..." : "Jadikan Default"}
              </button>
              <button
                type="button"
                onClick={resetToDefaultSemester}
                className="rounded-lg bg-[#1D4ED8] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#1E40AF]"
              >
                Kembali ke Smt {defaultSemester}
              </button>
            </div>
          </div>
        )}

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
          initialSemester={defaultSemester}
          onClose={() => setClassModalOpen(false)}
          onSaved={() => {
            resetToDefaultSemester();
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
