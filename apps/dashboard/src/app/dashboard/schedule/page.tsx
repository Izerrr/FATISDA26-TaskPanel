"use client";

import { AGAMA_OPTIONS } from "@/lib/schedule/constants";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Calendar,
  CalendarDays,
  GraduationCap,
  MessageSquareShare,
  Sparkles,
  Table,
  UserRound,
  WifiOff,
} from "lucide-react";

import { useAgamaPreference } from "@/hooks/useAgamaPreference";
import { useGuild } from "@/components/providers/GuildProvider";
import { useSchedule } from "@/hooks/useSchedule";
import { useExamMode } from "@/hooks/useExamMode";
import { useRole } from "@/hooks/useRole";
import { useTasks } from "@/hooks/useTasks";
import { getTodayDay, sortSchedules } from "@/lib/schedule-utils";

import { DashboardFrame } from "@/components/dashboard/DashboardFrame";
import { ScheduleSyncPanel } from "@/components/schedule/ScheduleSyncPanel";
import { RoomLocationBadge } from "@/components/schedule/RoomLocationBadge";
import type { BroadcastModalTarget } from "@/components/schedule/WhatsAppBroadcastModal";

const ScheduleExportModal = dynamic(
  () => import("@/components/schedule/ScheduleExportModal").then((m) => m.ScheduleExportModal),
  { ssr: false }
);
const ScheduleAiMatcher = dynamic(
  () => import("@/components/schedule/ScheduleAiMatcher").then((m) => m.ScheduleAiMatcher),
  { ssr: false }
);
const WhatsAppBroadcastModal = dynamic(
  () => import("@/components/schedule/WhatsAppBroadcastModal").then((m) => m.WhatsAppBroadcastModal),
  { ssr: false }
);

const DAYS = [
  { value: 1, label: "Senin" },
  { value: 2, label: "Selasa" },
  { value: 3, label: "Rabu" },
  { value: 4, label: "Kamis" },
  { value: 5, label: "Jumat" },
  { value: 6, label: "Sabtu" },
  { value: 7, label: "Minggu" },
];

function getProdiLabel(prodi: string | null | undefined) {
  switch (prodi) {
    case "INFORMATIKA":
      return "Informatika";

    case "SAINS_DATA":
      return "Sains Data";

    case "INFORMATIKA_PSDKU_KEBUMEN":
      return "Informatika PSDKU Kebumen";

    default:
      return null;
  }
}

const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];



function ScheduleContent() {
  const { user } = useRole();
  const { selectedGuild } = useGuild();
  const { tasks } = useTasks(selectedGuild);
  const { examMode } = useExamMode();
  const searchParams = useSearchParams();
  const highlightCourseId = searchParams.get("courseId");

  const [selectedSemester, setSelectedSemester] = useState<number>(user?.semester ?? 1);
  const [selectedAgama, handleAgamaChange] = useAgamaPreference();
  const [broadcastTarget, setBroadcastTarget] = useState<BroadcastModalTarget | null>(null);

  useEffect(() => {
    if (user?.semester) {
      setSelectedSemester(user.semester);
    }
  }, [user?.semester]);

  const { schedules, isLoading, isError, isOfflineCache, mutate } = useSchedule({
    semester: selectedSemester,
    agama: selectedAgama,
  });

  const today = getTodayDay();
  const [selectedDay, setSelectedDay] = useState(today);

  const highlightSchedName = useMemo(() => {
    if (!highlightCourseId?.startsWith("sched-")) return null;
    try {
      return decodeURIComponent(highlightCourseId.slice(6)).trim().toLowerCase();
    } catch {
      return highlightCourseId.slice(6).trim().toLowerCase();
    }
  }, [highlightCourseId]);

  useEffect(() => {
    if (!highlightCourseId || schedules.length === 0) return;
    const match = schedules.find(
      (s) =>
        s.courseId === highlightCourseId ||
        s.course?.id === highlightCourseId ||
        (highlightSchedName !== null && (s.course?.name ?? s.courseName ?? "").trim().toLowerCase() === highlightSchedName),
    );
    if (match) {
      setSelectedDay(match.day);
    }
  }, [highlightCourseId, highlightSchedName, schedules]);

  const dayCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const s of schedules) {
      counts[s.day] = (counts[s.day] ?? 0) + 1;
    }
    return counts;
  }, [schedules]);

  const selectedSchedules = useMemo(() => {
    return sortSchedules(schedules.filter((schedule) => schedule.day === selectedDay));
  }, [schedules, selectedDay]);

  const prodiLabel = getProdiLabel(user?.prodi);
  const isAdmin = user?.roles?.some((r) => ["ADMIN", "OWNER"].includes(r));

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [showAiMatcher, setShowAiMatcher] = useState(false);

  const selectedDayLabel = DAYS.find((d) => d.value === selectedDay)?.label ?? "Senin";
  const userKelas = user?.kelas ?? "A";

  function findTasksForCourse(courseName: string, courseId?: string | null) {
    const normalizedName = courseName.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (t.status === "DONE") return false;
        if (courseId && t.courseId === courseId) return true;
        if (t.course?.name && t.course.name.trim().toLowerCase() === normalizedName) return true;
        return false;
      })
      .map((t) => ({
        title: t.title,
        dueDate: t.dueDate,
      }));
  }

  return (
    <DashboardFrame>
      <div className="w-full max-w-full min-w-0 space-y-5 sm:space-y-6">
        {/* Navigation Bar between Personal, Grand, Exam, and AI */}
        <div className="flex w-full max-w-full min-w-0 flex-col gap-3 border-b border-liquid-border pb-4 dark:border-white/[0.08] sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex w-full max-w-full min-w-0 items-center gap-2 overflow-x-auto pb-0.5 sm:w-auto">
            <div className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-liquid-accent/10 px-3.5 py-2.5 text-xs font-bold text-liquid-accent dark:bg-[#2563EB]/20 dark:text-blue-300 sm:py-2">
              <CalendarDays className="h-4 w-4 shrink-0" />
              <span>
                Jadwal Saya<span className="hidden sm:inline"> (Personal)</span>
              </span>
            </div>

            <Link
              href="/dashboard/schedule/grand"
              className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:border-blue-300 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111318] dark:text-slate-300 dark:hover:bg-[#1B1F27] sm:py-2"
            >
              <Table className="h-3.5 w-3.5 shrink-0 text-sky-500" />
              <span>
                Grand<span className="hidden sm:inline"> Spreadsheet</span>
              </span>
            </Link>

            <Link
              href="/dashboard/schedule/exam"
              className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-amber-200/80 bg-amber-50/60 px-3.5 py-2.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-900/40 sm:py-2"
            >
              <GraduationCap className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Jadwal UTS / UAS</span>
              {examMode?.enabled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  {examMode.activeType}
                </span>
              )}
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setShowAiMatcher(!showAiMatcher)}
            className={`flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-4 py-2.5 text-xs font-bold shadow-sm transition sm:w-auto sm:py-2 ${
              showAiMatcher
                ? "bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-sky-500/20"
                : "border border-blue-300/80 bg-blue-50/80 text-[#1D4ED8] hover:bg-blue-100/80 dark:border-[#2563EB]/30 dark:bg-[#2563EB]/15 dark:text-blue-300 dark:hover:bg-[#2563EB]/25"
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>{showAiMatcher ? "Tutup AI Matcher" : "AI Matcher & Jam Kosong"}</span>
          </button>
        </div>

        {/* AI Matcher Panel (Expandable) */}
        {showAiMatcher && (
          <ScheduleAiMatcher
            defaultProdi={user?.prodi || "INFORMATIKA"}
            defaultSemester={selectedSemester}
            onClose={() => setShowAiMatcher(false)}
          />
        )}

        {/* Header with Title & Actions */}
        <section className="flex w-full max-w-full min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CalendarDays className="h-5 w-5 shrink-0 text-liquid-accent" />
              <h1 className="text-xl font-bold text-liquid-text dark:text-slate-100">
                Jadwal Kuliah
              </h1>
              {isOfflineCache && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-[#161920] dark:text-slate-300">
                  <WifiOff className="h-3 w-3" />
                  Mode Offline
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-liquid-text-secondary dark:text-slate-400">
              Jadwal perkuliahan mingguan per program studi, kelas, dan semester.
            </p>
            {(prodiLabel || user?.kelas) && (
              <p className="mt-1.5 text-xs font-medium text-liquid-text-secondary dark:text-slate-400">
                {prodiLabel}
                {user?.kelas ? ` · Kelas ${user.kelas}` : ""}
              </p>
            )}
          </div>

          <div className="flex w-full max-w-full min-w-0 flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            {/* Export Button */}
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-liquid-border bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111318] dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-[#1B1F27] sm:w-auto sm:py-2"
            >
              <Calendar className="h-4 w-4 text-liquid-accent" />
              <span>Ekspor Kalender</span>
            </button>

            {/* Agama Selector */}
            <div className="flex w-full max-w-full min-w-0 items-center gap-1.5 rounded-2xl border border-liquid-border bg-white p-1.5 shadow-sm dark:border-white/[0.08] dark:bg-[#111318] sm:w-auto">
              <span className="shrink-0 px-2 text-xs font-semibold text-liquid-text-secondary dark:text-slate-400">
                Agama
              </span>
              <div className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto">
                {AGAMA_OPTIONS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => handleAgamaChange(item.value)}
                    className={`h-8 shrink-0 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold transition ${
                      selectedAgama === item.value
                        ? "bg-liquid-accent text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1B1F27] dark:hover:text-slate-100"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Semester Selector */}
            <div className="flex w-full max-w-full min-w-0 items-center gap-1.5 rounded-2xl border border-liquid-border bg-white p-1.5 shadow-sm dark:border-white/[0.08] dark:bg-[#111318] sm:w-auto">
              <span className="shrink-0 px-2 text-xs font-semibold text-liquid-text-secondary dark:text-slate-400">
                <span className="sm:hidden">Smt</span>
                <span className="hidden sm:inline">Semester</span>
              </span>
              <div className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto">
                {SEMESTERS.map((sem) => (
                  <button
                    key={sem}
                    type="button"
                    onClick={() => setSelectedSemester(sem)}
                    className={`h-8 w-8 shrink-0 rounded-xl text-xs font-bold transition ${
                      selectedSemester === sem
                        ? "bg-liquid-accent text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1B1F27] dark:hover:text-slate-100"
                    }`}
                  >
                    {sem}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Export Modal */}
        {exportModalOpen && (
          <ScheduleExportModal
            open={exportModalOpen}
            schedules={schedules}
            semester={selectedSemester}
            kelas={user?.kelas}
            onClose={() => setExportModalOpen(false)}
          />
        )}

        {isAdmin && user?.prodi && user?.kelas && <ScheduleSyncPanel />}

        {/* Day Selector + Day Summary Broadcast Button */}
        <div className="flex w-full max-w-full min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex w-full max-w-full min-w-0 gap-2 overflow-x-auto pb-1 sm:w-auto">
            {DAYS.map((day) => {
              const isToday = day.value === today;
              const isSelected = selectedDay === day.value;

              return (
                <button
                  key={day.value}
                  type="button"
                  onClick={() => setSelectedDay(day.value)}
                  className={`relative shrink-0 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                    isSelected
                      ? "bg-liquid-accent text-white shadow-sm"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111318] dark:text-slate-300 dark:hover:bg-[#1B1F27]"
                  }`}
                >
                  {day.label}
                  {dayCounts[day.value] > 0 && (
                    <span
                      className={`ml-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                      }`}
                    >
                      {dayCounts[day.value]}
                    </span>
                  )}
                  {isToday && (
                    <span
                      className={`ml-1.5 inline-block h-1.5 w-1.5 rounded-full ${
                        isSelected ? "bg-white" : "bg-liquid-accent"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {selectedSchedules.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setBroadcastTarget({
                  kind: "day",
                  mode: "course",
                  kelas: userKelas,
                  dayName: selectedDayLabel,
                  dayNum: selectedDay,
                  items: selectedSchedules.map((s) => ({
                    courseName: s.courseName ?? s.course?.name ?? "Mata Kuliah",
                    startTime: s.startTime,
                    endTime: s.endTime,
                    room: s.room,
                    lecturer: s.lecturer,
                  })),
                })
              }
              className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs font-bold text-emerald-700 shadow-sm transition hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 sm:w-auto"
            >
              <MessageSquareShare className="h-3.5 w-3.5 shrink-0" />
              <span>Broadcast Hari {selectedDayLabel}</span>
            </button>
          )}
        </div>

        {/* Schedule List / Card */}
        <section className="w-full max-w-full min-w-0 rounded-2xl border border-liquid-border bg-white p-3.5 shadow-glass dark:border-white/[0.08] dark:bg-[#111318] sm:p-5">
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex gap-4 rounded-xl border border-slate-100 p-4 dark:border-white/[0.08]"
                >
                  <div className="w-20 shrink-0 space-y-2">
                    <div className="h-4 w-14 animate-pulse rounded bg-slate-200 dark:bg-[#161920]" />
                    <div className="h-3 w-10 animate-pulse rounded bg-slate-100 dark:bg-slate-700" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2 border-l border-slate-100 pl-4 dark:border-white/[0.08]">
                    <div className="h-4 w-48 animate-pulse rounded bg-slate-200 dark:bg-[#161920]" />
                    <div className="h-3 w-28 animate-pulse rounded bg-slate-100 dark:bg-slate-700" />
                    <div className="flex gap-3 pt-1">
                      <div className="h-3 w-20 animate-pulse rounded bg-slate-100 dark:bg-slate-700" />
                      <div className="h-3 w-32 animate-pulse rounded bg-slate-100 dark:bg-slate-700" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm font-medium text-red-600 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-400 sm:flex-row sm:items-center sm:justify-between">
              <span>Gagal memuat jadwal untuk semester ini.</span>
              <button
                type="button"
                onClick={() => void mutate()}
                className="inline-flex shrink-0 items-center justify-center rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700"
              >
                Coba Lagi
              </button>
            </div>
          ) : selectedSchedules.length === 0 ? (
            <div className="rounded-xl bg-slate-50/80 p-8 text-center dark:bg-[#161920]/40">
              <CalendarDays className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-semibold text-liquid-text dark:text-slate-100">
                Tidak ada kelas
              </p>
              <p className="mt-1 text-xs text-liquid-text-secondary dark:text-slate-400">
                Tidak ada jadwal kuliah untuk hari {selectedDayLabel} di Semester{" "}
                {selectedSemester}.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedSchedules.map((schedule) => {
                const cName = schedule.courseName ?? schedule.course?.name ?? "Mata kuliah";
                const courseTasks = findTasksForCourse(cName, schedule.courseId);
                const resolvedCourseId = schedule.courseId ?? schedule.course?.id ?? null;
                const isHighlighted = Boolean(
                  highlightCourseId &&
                    (resolvedCourseId === highlightCourseId ||
                      (highlightSchedName !== null && cName.trim().toLowerCase() === highlightSchedName)),
                );

                return (
                  <div
                    key={schedule.id}
                    className={`group flex flex-col gap-3 rounded-2xl border p-3.5 transition-all duration-200 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4 ${
                      isHighlighted
                        ? "border-[#2563EB] bg-blue-50/40 ring-2 ring-[#2563EB]/20 dark:border-[#2563EB] dark:bg-[#2563EB]/10"
                        : "border-slate-100 hover:border-slate-200 dark:border-white/[0.08] dark:hover:border-white/20"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
                      <div className="w-14 shrink-0 sm:w-[4.5rem]">
                        <p className="text-sm font-bold text-liquid-text dark:text-slate-100">
                          {schedule.startTime}
                        </p>
                        <p className="mt-0.5 text-[11px] text-liquid-text-secondary dark:text-slate-400">
                          {schedule.endTime}
                        </p>
                      </div>

                      <div className="min-w-0 flex-1 border-l border-slate-100 pl-3 dark:border-white/[0.08] sm:pl-4">
                        {resolvedCourseId ? (
                          <Link
                            href={`/dashboard/courses/${encodeURIComponent(resolvedCourseId)}`}
                            className="inline-block text-sm font-semibold text-liquid-text transition-colors hover:underline group-hover:text-liquid-accent dark:text-slate-100 dark:group-hover:text-blue-400"
                          >
                            {cName}
                          </Link>
                        ) : (
                          <p className="text-sm font-semibold text-liquid-text transition-colors group-hover:text-liquid-accent dark:text-slate-100 dark:group-hover:text-blue-400">
                            {cName}
                          </p>
                        )}

                        {schedule.course?.code && (
                          <p className="mt-0.5 text-[11px] font-medium text-liquid-text-secondary dark:text-slate-400">
                            {schedule.course.code}
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-liquid-text-secondary dark:text-slate-400">
                          {schedule.room && <RoomLocationBadge room={schedule.room} compact />}

                          {schedule.lecturer && (
                            <span className="flex min-w-0 items-center gap-1">
                              <UserRound className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500" />
                              <span className="truncate">{schedule.lecturer}</span>
                            </span>
                          )}

                          {courseTasks.length > 0 && resolvedCourseId && (
                            <Link
                              href={`/dashboard/tasks?courseId=${encodeURIComponent(resolvedCourseId)}`}
                              className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8] transition hover:bg-blue-100 dark:border-[#2563EB]/30 dark:bg-[#2563EB]/15 dark:text-blue-300"
                            >
                              {courseTasks.length} tugas aktif
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end border-t border-slate-100 pt-2.5 dark:border-white/[0.08] sm:border-t-0 sm:pt-0">
                      <button
                        type="button"
                        onClick={() =>
                          setBroadcastTarget({
                            kind: "single",
                            mode: "course",
                            kelas: schedule.kelas || userKelas,
                            courseName: cName,
                            startTime: schedule.startTime,
                            endTime: schedule.endTime,
                            room: schedule.room,
                            lecturer: schedule.lecturer,
                            dayName: selectedDayLabel,
                            dayNum: selectedDay,
                            tasks: courseTasks,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
                      >
                        <MessageSquareShare className="h-3.5 w-3.5" />
                        <span>Broadcast WA</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {broadcastTarget && (
        <WhatsAppBroadcastModal
          target={broadcastTarget}
          onClose={() => setBroadcastTarget(null)}
        />
      )}
    </DashboardFrame>
  );
}

export default function SchedulePage() {
  return (
    <Suspense fallback={null}>
      <ScheduleContent />
    </Suspense>
  );
}
