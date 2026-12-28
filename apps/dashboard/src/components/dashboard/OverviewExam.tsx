"use client";

import { AGAMA_OPTIONS } from "@/lib/schedule/constants";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  Clock,
  GraduationCap,
  MapPin,
  MessageSquareShare,
} from "lucide-react";
import type { Prodi } from "@/types";
import { getWibParts, wibDate } from "@/lib/datetime";
import { formatExamDuration } from "@/lib/schedule/exam/constants";
import { useAgamaPreference } from "@/hooks/useAgamaPreference";
import { useExamSchedule } from "@/hooks/useExamSchedule";
import { useExamMode } from "@/hooks/useExamMode";
import { useRole } from "@/hooks/useRole";
import { useVault } from "@/hooks/useVault";
import { useExamReadiness } from "@/hooks/useExamReadiness";
import { useCourses } from "@/hooks/useCourses";
import { useTasks } from "@/hooks/useTasks";
import { useGuild } from "@/components/providers/GuildProvider";
import { RoomLocationBadge } from "@/components/schedule/RoomLocationBadge";
import { ExamReadinessStrip } from "@/components/schedule/ExamReadinessStrip";
import { buildStudyTaskPresetForExam } from "@/lib/exam-readiness";
import { getExamNatureMeta, hasFilledExamGuideline } from "@/lib/schedule/exam/guidelines";
import type { TaskInitialPreset } from "@/components/kanban/NewTaskModal";
import type { BroadcastModalTarget } from "@/components/schedule/WhatsAppBroadcastModal";

const NewTaskModal = dynamic(
  () => import("@/components/kanban/NewTaskModal").then((m) => m.NewTaskModal),
  { ssr: false }
);

const WhatsAppBroadcastModal = dynamic(
  () => import("@/components/schedule/WhatsAppBroadcastModal").then((m) => m.WhatsAppBroadcastModal),
  { ssr: false }
);

interface OverviewExamProps {
  semester?: number | null;
  kelas?: string | null;
  prodi?: Prodi | null;
}



export function OverviewExam({ semester, kelas, prodi }: OverviewExamProps) {
  const { user, roles } = useRole();
  const { selectedGuild } = useGuild();
  const { courses } = useCourses();
  const { mutate: mutateTasks } = useTasks(selectedGuild || undefined);
  const { vaults } = useVault();
  const { getExamState, toggleStep } = useExamReadiness();
  const { examMode, isLoading: modeLoading } = useExamMode();

  const currentSemester = semester ?? user?.semester ?? 1;
  const currentKelas = kelas ?? user?.kelas ?? "A";
  const currentProdi: Prodi = prodi ?? user?.prodi ?? "INFORMATIKA";

  const [selectedAgama, handleAgamaChange] = useAgamaPreference();
  const [broadcastTarget, setBroadcastTarget] = useState<BroadcastModalTarget | null>(null);
  const [studyTaskPreset, setStudyTaskPreset] = useState<TaskInitialPreset | null>(null);
  const [studyTaskNotice, setStudyTaskNotice] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    try {
      if (localStorage.getItem("taskpanel_exam_overview_expanded") === "true") {
        setExpanded(true);
      }
    } catch {}
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      setNowMs(Date.now());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  function handleToggleExpanded() {
    setExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("taskpanel_exam_overview_expanded", String(next));
      } catch {}
      return next;
    });
  }

  const activeExamType = examMode.activeType ?? "UTS";

  const { exams, isLoading, isError, mutate } = useExamSchedule({
    prodi: currentProdi,
    semester: currentSemester,
    kelas: currentKelas,
    type: activeExamType,
    agama: selectedAgama,
  });

  const upcomingExams = useMemo(() => {
    const nowWib = getWibParts(new Date(nowMs));
    return [...exams].map((exam) => {
      const examParts = getWibParts(new Date(exam.date));
      const [h, m] = exam.startTime.split(/[:.]/).map((n) => parseInt(n, 10) || 0);
      const startDateTime = wibDate(examParts.year, examParts.month, examParts.day, h, m);

      const [endH, endM] = exam.endTime.split(/[:.]/).map((n) => parseInt(n, 10) || 0);
      const endDateTime = wibDate(examParts.year, examParts.month, examParts.day, endH, endM);

      const diffMs = startDateTime.getTime() - nowMs;
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      const diffHours = Math.ceil(diffMs / (1000 * 60 * 60));

      const isToday =
        nowWib.year === examParts.year &&
        nowWib.month === examParts.month &&
        nowWib.day === examParts.day;
      const isPast = endDateTime.getTime() < nowMs;
      const isOngoing = nowMs >= startDateTime.getTime() && nowMs <= endDateTime.getTime();

      return {
        ...exam,
        startDateTime,
        endDateTime,
        diffDays,
        diffHours,
        isToday,
        isPast,
        isOngoing,
      };
    });
  }, [exams, nowMs]);

  const sortedExams = useMemo(() => {
    return [...upcomingExams].sort((a, b) => {
      const dateDiff = a.startDateTime.getTime() - b.startDateTime.getTime();
      if (dateDiff !== 0) return dateDiff;
      return a.startTime.localeCompare(b.startTime);
    });
  }, [upcomingExams]);

  const nextExam = useMemo(() => {
    return [...upcomingExams]
      .filter((e) => !e.isPast)
      .sort((a, b) => a.startDateTime.getTime() - b.startDateTime.getTime())[0];
  }, [upcomingExams]);

  // If Admin disabled Exam Mode, hide completely
  if (!modeLoading && !examMode.enabled) {
    return null;
  }

  if (isLoading || modeLoading) {
    return (
      <div className="animate-pulse rounded-2xl border border-liquid-border bg-white p-5 shadow-glass dark:border-white/[0.08] dark:bg-[#111318]">
        <div className="mb-3 h-6 w-48 rounded-lg bg-slate-200 dark:bg-[#161920]" />
        <div className="mb-3 h-16 rounded-xl bg-slate-100 dark:bg-[#161920]/60" />
        <div className="space-y-2">
          <div className="h-12 rounded-xl bg-slate-100 dark:bg-[#161920]/40" />
          <div className="h-12 rounded-xl bg-slate-100 dark:bg-[#161920]/40" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <section className="flex flex-col gap-2.5 rounded-2xl border border-amber-200/80 bg-white p-4 shadow-glass dark:border-amber-800/40 dark:bg-[#111318] sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Jadwal ujian belum dapat dimuat</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Periksa koneksi lalu coba muat ulang.</p>
        </div>
        <button
          type="button"
          onClick={() => void mutate()}
          className="inline-flex shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
        >
          Coba Lagi
        </button>
      </section>
    );
  }

  if (exams.length === 0) {
    return null;
  }

  const fullExamTitle =
    activeExamType === "UAS"
      ? "Jadwal Ujian Akhir Semester (UAS)"
      : "Jadwal Ujian Tengah Semester (UTS)";

  return (
    <>
      <section className="w-full max-w-full min-w-0 rounded-2xl border border-liquid-border/90 bg-white p-4 shadow-glass dark:border-white/[0.08] dark:bg-[#111318] sm:p-5">
        {/* Compact Collapsible Header */}
        <div className="flex w-full max-w-full min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="text-sm font-bold text-liquid-text dark:text-slate-100 sm:text-base">
                  {fullExamTitle}
                </h2>
                <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                  {nextExam
                    ? nextExam.isOngoing
                      ? "Berlangsung"
                      : nextExam.isToday
                        ? "Hari Ini"
                        : `${nextExam.diffDays} Hari Lagi`
                    : `${exams.length} Sesi`}
                </span>
              </div>
              {nextExam ? (
                <p className="mt-0.5 truncate text-xs text-liquid-text-secondary dark:text-slate-400">
                  Berikutnya: <strong className="font-semibold text-slate-700 dark:text-slate-200">{nextExam.courseName}</strong> · {nextExam.dayName}, {nextExam.dateStr} · {nextExam.startTime} · Ruang {nextExam.room}
                </p>
              ) : (
                <p className="mt-0.5 truncate text-xs text-liquid-text-secondary dark:text-slate-400">
                  Semester {currentSemester} · Kelas {currentKelas} · {exams.length} mata kuliah
                </p>
              )}
            </div>
          </div>

          <div className="flex w-full shrink-0 items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-white/[0.08] sm:w-auto sm:justify-end sm:border-t-0 sm:pt-0">
            <Link
              href="/dashboard/schedule/exam"
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-amber-600 transition hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/30"
            >
              <span>Jadwal Lengkap</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <button
              type="button"
              onClick={handleToggleExpanded}
              aria-expanded={expanded}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] dark:border-white/10 dark:bg-[#161920]/80 dark:text-slate-200 dark:hover:bg-[#1B1F27]"
            >
              <span>{expanded ? "Tutup Detail" : "Lihat Detail"}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${expanded ? "rotate-180" : "rotate-0"}`}
              />
            </button>
          </div>
        </div>

        {/* Collapsible Accordion Body */}
        <div className="accordion-grid" data-open={expanded}>
          <div className="accordion-inner">
            <div className="mt-4 space-y-4 border-t border-slate-100 pt-4 dark:border-white/[0.08]">
              {/* Filter Bar */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-liquid-text-secondary dark:text-slate-400">
                  {examMode.semesterLabel || `Semester ${currentSemester}`} · Kelas {currentKelas} · Agama{" "}
                  {AGAMA_OPTIONS.find((a) => a.value === selectedAgama)?.label ?? selectedAgama} ({exams.length} mata kuliah)
                </p>

                <div className="w-full overflow-x-auto no-scrollbar pb-0.5 sm:w-auto">
                  <div className="inline-flex min-w-max items-center gap-1 rounded-xl border border-slate-200/70 bg-slate-100/90 p-0.5 dark:border-white/10 dark:bg-[#161920]/80">
                    {AGAMA_OPTIONS.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => handleAgamaChange(item.value)}
                        className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          selectedAgama === item.value
                            ? "bg-white font-bold text-amber-700 shadow-sm dark:bg-[#111318] dark:text-amber-300"
                            : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Hero: Next Exam Countdown Banner */}
              {nextExam ? (
                <div className="w-full max-w-full min-w-0 rounded-xl border border-amber-200/80 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent p-3.5 dark:border-amber-900/50 dark:from-amber-950/40 dark:via-amber-950/20 sm:p-4">
                  <div className="flex w-full max-w-full min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
                        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-amber-500" />
                        <span className="truncate">
                          {nextExam.isOngoing
                            ? "SEDANG BERLANGSUNG SEKARANG"
                            : nextExam.isToday
                              ? "UJIAN HARI INI"
                              : nextExam.diffDays === 1
                                ? "UJIAN BESOK"
                                : `UJIAN BERIKUTNYA (${nextExam.diffDays} HARI LAGI)`}
                        </span>
                      </div>
                      <h3 className="mt-1 truncate text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg">
                        {nextExam.courseName}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <span className="flex items-center gap-1.5 font-medium">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                          {nextExam.dayName}, {nextExam.dateStr}
                        </span>
                        <span className="flex items-center gap-1.5 font-medium">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                          {nextExam.startTime} - {nextExam.endTime} WIB
                        </span>
                        <span className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                          Ruang: {nextExam.room}
                        </span>
                      </div>
                      {hasFilledExamGuideline(nextExam.guideline) && nextExam.guideline && (
                        <div className="mt-2.5 flex flex-wrap items-start gap-2 rounded-lg border border-amber-200/70 bg-white/75 px-2.5 py-2 text-[11px] text-slate-700 dark:border-amber-900/40 dark:bg-[#111318]/60 dark:text-slate-300">
                          <span
                            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${getExamNatureMeta(nextExam.guideline.natureType).badgeClass}`}
                          >
                            {getExamNatureMeta(nextExam.guideline.natureType).shortLabel}
                          </span>
                          <span className="min-w-0 flex-1 line-clamp-2">
                            {nextExam.guideline.materialScope ||
                              nextExam.guideline.examFormat ||
                              nextExam.guideline.equipmentNotes}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:items-center">
                      <button
                        type="button"
                        onClick={() =>
                          setBroadcastTarget({
                            kind: "single",
                            mode: "exam",
                            examType: activeExamType,
                            kelas: currentKelas,
                            courseName: nextExam.courseName,
                            startTime: nextExam.startTime,
                            endTime: nextExam.endTime,
                            room: nextExam.room,
                            dayName: nextExam.dayName,
                            dayNum: nextExam.dayNum,
                            dateStr: nextExam.dateStr,
                            date: nextExam.date,
                            guideline: nextExam.guideline
                              ? {
                                  natureLabel:
                                    nextExam.guideline.natureType === "PENDING"
                                      ? "Menunggu info dari dosen"
                                      : getExamNatureMeta(nextExam.guideline.natureType).shortLabel,
                                  examFormat: nextExam.guideline.examFormat,
                                  materialScope: nextExam.guideline.materialScope,
                                  equipmentNotes: nextExam.guideline.equipmentNotes,
                                }
                              : null,
                          })
                        }
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-emerald-300/80 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                      >
                        <MessageSquareShare className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Broadcast WA</span>
                      </button>

                      <Link
                        href="/dashboard/schedule/exam"
                        className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-amber-600 px-3 py-2 text-center text-xs font-bold text-white shadow-sm transition hover:bg-amber-700 active:scale-95"
                      >
                        <span className="truncate">Lihat Sesi</span>
                      </Link>
                    </div>
                  </div>

                  <div className="mt-3">
                    <ExamReadinessStrip
                      compact
                      examId={nextExam.id}
                      courseName={nextExam.courseName}
                      vaults={vaults}
                      readinessState={getExamState(nextExam.id)}
                      onToggleStep={toggleStep}
                      isPast={nextExam.isPast}
                      onCreateStudyTask={() => setStudyTaskPreset(buildStudyTaskPresetForExam(nextExam))}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <span>
                    🎉 Semua sesi ujian {activeExamType} semester ini telah selesai! Selamat beristirahat.
                  </span>
                </div>
              )}

              {/* Compact List of Upcoming Exams */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-liquid-text-secondary dark:text-slate-400">
                  Agenda Sesi {activeExamType} Kelas {currentKelas}:
                </div>

                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {sortedExams.slice(0, 6).map((exam) => (
                    <div
                      key={exam.id}
                      className={`rounded-xl border p-3 transition-colors ${
                        exam.isOngoing
                          ? "border-amber-300 bg-amber-50/50 ring-1 ring-amber-400 dark:border-amber-800 dark:bg-amber-950/40"
                          : exam.isPast
                            ? "border-slate-100 bg-slate-50/50 opacity-60 dark:border-white/[0.08] dark:bg-[#161920]/30"
                            : "border-slate-100 bg-white hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111318]/80 dark:hover:bg-[#1B1F27]/50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-liquid-text dark:text-slate-100">
                            {exam.courseName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-liquid-text-secondary dark:text-slate-400">
                            {exam.dayName}, {exam.dateStr}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-[#161920] dark:text-slate-300">
                          {formatExamDuration(exam.startTime, exam.endTime)}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100/70 pt-1.5 text-[11px] dark:border-white/[0.08]">
                        <RoomLocationBadge room={exam.room} variant="amber" compact />
                        <span className="shrink-0 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {exam.startTime} - {exam.endTime} WIB
                        </span>
                      </div>

                      <div className="mt-2">
                        <ExamReadinessStrip
                          compact
                          examId={exam.id}
                          courseName={exam.courseName}
                          vaults={vaults}
                          readinessState={getExamState(exam.id)}
                          onToggleStep={toggleStep}
                          isPast={exam.isPast}
                          onCreateStudyTask={() => setStudyTaskPreset(buildStudyTaskPresetForExam(exam))}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {studyTaskNotice && (
                  <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                    {studyTaskNotice}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {broadcastTarget && (
        <WhatsAppBroadcastModal
          target={broadcastTarget}
          onClose={() => setBroadcastTarget(null)}
        />
      )}

      {studyTaskPreset && (
        <NewTaskModal
          open={Boolean(studyTaskPreset)}
          guildId={selectedGuild || ""}
          courses={courses}
          roles={roles}
          user={user}
          userId={user?.id}
          initialPreset={studyTaskPreset}
          onClose={() => setStudyTaskPreset(null)}
          onCreated={async () => {
            const titleSnapshot = studyTaskPreset.title || "Tugas belajar";
            await mutateTasks();
            setStudyTaskNotice(`"${titleSnapshot}" berhasil ditambahkan ke Papan Tugas.`);
          }}
        />
      )}
    </>
  );
}
