"use client";

import { AGAMA_OPTIONS } from "@/lib/schedule/constants";

import { useEffect, useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownCircle,
  BookOpen,
  Calendar,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  ClipboardPaste,
  Clock,
  Download,
  GraduationCap,
  MessageSquareShare,
  Pencil,
  RefreshCw,
  Search,
  Settings2,
  Table,
  UserCheck,
  WifiOff,
} from "lucide-react";

import { useAgamaPreference } from "@/hooks/useAgamaPreference";
import { useRole } from "@/hooks/useRole";
import { useExamSchedule } from "@/hooks/useExamSchedule";
import { useExamMode } from "@/hooks/useExamMode";
import { useVault } from "@/hooks/useVault";
import { useExamReadiness } from "@/hooks/useExamReadiness";
import { useCourses } from "@/hooks/useCourses";
import { useTasks } from "@/hooks/useTasks";
import { useGuild } from "@/components/providers/GuildProvider";
import { DashboardFrame } from "@/components/dashboard/DashboardFrame";
import { ExamScheduleSyncPanel } from "@/components/schedule/ExamScheduleSyncPanel";
import { RoomLocationBadge } from "@/components/schedule/RoomLocationBadge";
import { ExamReadinessStrip } from "@/components/schedule/ExamReadinessStrip";
import { buildStudyTaskPresetForExam } from "@/lib/exam-readiness";
import { canManageTargetScope } from "@/lib/task-access";
import {
  PRODI_DISPLAY_LABELS,
  getExamNatureMeta,
  hasFilledExamGuideline,
} from "@/lib/schedule/exam/guidelines";
import type { TaskInitialPreset } from "@/components/kanban/NewTaskModal";
import type { BroadcastModalTarget } from "@/components/schedule/WhatsAppBroadcastModal";
import type { BroadcastExamGuideline } from "@/lib/whatsapp-broadcast";

const NewTaskModal = dynamic(
  () => import("@/components/kanban/NewTaskModal").then((m) => m.NewTaskModal),
  { ssr: false }
);

const WhatsAppBroadcastModal = dynamic(
  () => import("@/components/schedule/WhatsAppBroadcastModal").then((m) => m.WhatsAppBroadcastModal),
  { ssr: false }
);

const ExamGuidelineModal = dynamic(
  () => import("@/components/schedule/ExamGuidelineModal").then((m) => m.ExamGuidelineModal),
  { ssr: false }
);

const ExamGuidelineMasterModal = dynamic(
  () =>
    import("@/components/schedule/ExamGuidelineMasterModal").then(
      (m) => m.ExamGuidelineMasterModal,
    ),
  { ssr: false }
);
import { formatExamDuration } from "@/lib/schedule/exam/constants";
import { getWibParts } from "@/lib/datetime";
import { escapeIcsText } from "@/lib/calendar-feed";
import { downloadFile } from "@/lib/calendar-export";
import type { ExamGuideline, ExamSchedule, ExamType, Kelas, Prodi } from "@/types";

const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];
const KELAS_OPTIONS: Kelas[] = ["A", "B", "C", "D", "E"];

function toBroadcastGuideline(g?: ExamGuideline | null): BroadcastExamGuideline | null {
  if (!g) return null;
  const meta = getExamNatureMeta(g.natureType);
  return {
    natureLabel: g.natureType === "PENDING" ? "Menunggu info dari dosen" : meta.shortLabel,
    examFormat: g.examFormat,
    materialScope: g.materialScope,
    equipmentNotes: g.equipmentNotes,
  };
}


function parseMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(/[:.]/).map(Number);
  return (h || 0) * 60 + (m || 0);
}

export default function ExamSchedulePage() {
  const { user, roles } = useRole();
  const { selectedGuild } = useGuild();
  const { courses } = useCourses();
  const { mutate: mutateTasks } = useTasks(selectedGuild || undefined);
  const { vaults } = useVault();
  const { getExamState, toggleStep } = useExamReadiness();
  const { examMode } = useExamMode();

  const [activeType, setActiveType] = useState<ExamType>("UTS");
  const [hasSyncedTypeFromSetting, setHasSyncedTypeFromSetting] = useState(false);
  const [viewScope, setViewScope] = useState<"personal" | "all">("personal");
  const [selectedSemester, setSelectedSemester] = useState<string>(
    user?.semester ? String(user.semester) : "1",
  );
  const [selectedKelas, setSelectedKelas] = useState<string>(user?.kelas ?? "A");
  const [selectedAgama, handleAgamaChange] = useAgamaPreference();
  const { mutate: globalMutate } = useSWRConfig();
  const [searchQuery, setSearchQuery] = useState("");
  const [showSyncPanel, setShowSyncPanel] = useState(false);
  const [broadcastTarget, setBroadcastTarget] = useState<BroadcastModalTarget | null>(null);
  const [editingGuidelineExam, setEditingGuidelineExam] = useState<ExamSchedule | null>(null);
  const [showMasterModal, setShowMasterModal] = useState(false);
  const [expandedGuidelineIds, setExpandedGuidelineIds] = useState<Record<string, boolean>>({});
  const [studyTaskPreset, setStudyTaskPreset] = useState<TaskInitialPreset | null>(null);
  const [studyTaskNotice, setStudyTaskNotice] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  // Sync initial activeType with Admin Exam Mode setting
  useEffect(() => {
    if (!hasSyncedTypeFromSetting && examMode?.activeType) {
      setActiveType(examMode.activeType);
      setHasSyncedTypeFromSetting(true);
    }
  }, [examMode?.activeType, hasSyncedTypeFromSetting]);

  // Refresh live countdown every 30s
  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      setTick((t) => t + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (user?.semester) setSelectedSemester(String(user.semester));
    if (user?.kelas) setSelectedKelas(user.kelas);
  }, [user?.semester, user?.kelas]);

  const prodi: Prodi = user?.prodi ?? "INFORMATIKA";
  const isAdmin = user?.roles?.some((r) => ["ADMIN", "OWNER"].includes(r));

  const viewerScope = useMemo(
    () => ({
      prodi: user?.prodi ?? null,
      kelas: user?.kelas ?? null,
      roles: user?.roles ?? [],
    }),
    [user?.prodi, user?.kelas, user?.roles],
  );

  const querySemester =
    viewScope === "personal"
      ? (user?.semester ?? 1)
      : selectedSemester === "all"
        ? null
        : parseInt(selectedSemester, 10);
  const queryKelas =
    viewScope === "personal"
      ? (user?.kelas ?? "A")
      : selectedKelas === "all"
        ? null
        : selectedKelas;

  const { exams, isLoading, isError, isOfflineCache, mutate } = useExamSchedule({
    prodi,
    semester: querySemester,
    kelas: queryKelas,
    type: activeType,
    agama: selectedAgama,
  });

  const now = useMemo(() => {
    void tick;
    return new Date();
  }, [tick]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return exams;

    return exams.filter(
      (e) =>
        e.courseName.toLowerCase().includes(q) ||
        e.room.toLowerCase().includes(q) ||
        e.dayName.toLowerCase().includes(q) ||
        e.dateStr.toLowerCase().includes(q),
    );
  }, [exams, searchQuery]);

  const guidelineFilledCount = useMemo(
    () => filteredExams.filter((e) => hasFilledExamGuideline(e.guideline)).length,
    [filteredExams],
  );

  const canEditCurrentView = useMemo(() => {
    if (filteredExams.length === 0) {
      return canManageTargetScope(
        viewerScope,
        prodi,
        typeof queryKelas === "string" ? queryKelas : null,
      );
    }
    return filteredExams.some((e) => canManageTargetScope(viewerScope, e.prodi, e.kelas));
  }, [filteredExams, viewerScope, prodi, queryKelas]);

  function openRecapBroadcast() {
    const sortedForRecap = [...filteredExams].sort((a, b) => {
      const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return a.startTime.localeCompare(b.startTime);
    });

    const kelasLabel =
      typeof queryKelas === "string" && queryKelas !== "all"
        ? queryKelas
        : user?.kelas ?? sortedForRecap[0]?.kelas ?? "A";

    setBroadcastTarget({
      kind: "recap",
      examType: activeType,
      prodiLabel: PRODI_DISPLAY_LABELS[prodi] ?? prodi,
      kelas: kelasLabel,
      items: sortedForRecap.map((item) => ({
        courseName: item.courseName,
        dayName: item.dayName,
        dateStr: item.dateStr,
        startTime: item.startTime,
        endTime: item.endTime,
        room: item.room,
        guideline: toBroadcastGuideline(item.guideline),
      })),
    });
  }

  // Group filtered exams by calendar date chronologically
  const groupedByDate = useMemo(() => {
    const map = new Map<
      string,
      {
        idSlug: string;
        date: Date;
        dateStr: string;
        dayName: string;
        dayNum: number;
        list: ExamSchedule[];
      }
    >();

    filteredExams.forEach((exam) => {
      const key = `${exam.dayName}-${exam.dateStr}`;
      if (!map.has(key)) {
        map.set(key, {
          idSlug: `exam-day-${exam.dateStr.replace(/\s+/g, "-").toLowerCase()}`,
          date: new Date(exam.date),
          dateStr: exam.dateStr,
          dayName: exam.dayName,
          dayNum: exam.dayNum,
          list: [],
        });
      }
      map.get(key)!.list.push(exam);
    });

    return Array.from(map.values())
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .map((g) => ({
        ...g,
        list: [...g.list].sort((a, b) => {
          const timeDiff = a.startTime.localeCompare(b.startTime);
          if (timeDiff !== 0) return timeDiff;
          return a.kelas.localeCompare(b.kelas);
        }),
      }));
  }, [filteredExams]);

  // Detect schedule clashes on the same day (when viewing a single class or personal schedule)
  const clashingExamIds = useMemo(() => {
    const clashes = new Set<string>();
    if (viewScope === "all" && selectedKelas === "all") return clashes;

    groupedByDate.forEach((group) => {
      for (let i = 0; i < group.list.length; i++) {
        for (let j = i + 1; j < group.list.length; j++) {
          const a = group.list[i];
          const b = group.list[j];
          if (a.kelas !== b.kelas) continue;
          const startA = parseMinutes(a.startTime);
          const endA = parseMinutes(a.endTime);
          const startB = parseMinutes(b.startTime);
          const endB = parseMinutes(b.endTime);
          if (startA < endB && startB < endA) {
            clashes.add(a.id);
            clashes.add(b.id);
          }
        }
      }
    });
    return clashes;
  }, [groupedByDate, viewScope, selectedKelas]);

  // Find target group for "Loncat ke Ujian Terdekat" (WIB calendar day)
  const nearestDayGroup = useMemo(() => {
    const todayWib = getWibParts(now);
    const todayUtcDay = Date.UTC(todayWib.year, todayWib.month - 1, todayWib.day);
    return (
      groupedByDate.find((g) => {
        const gWib = getWibParts(g.date);
        const gUtcDay = Date.UTC(gWib.year, gWib.month - 1, gWib.day);
        return gUtcDay >= todayUtcDay;
      }) ?? null
    );
  }, [groupedByDate, now]);

  const handleJumpToNearest = () => {
    if (!nearestDayGroup) return;
    const el = document.getElementById(nearestDayGroup.idSlug);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleExportIcs = () => {
    if (filteredExams.length === 0) return;

    const pad = (n: number) => String(n).padStart(2, "0");
    const stampDate = new Date();
    const dtstamp = `${stampDate.getUTCFullYear()}${pad(stampDate.getUTCMonth() + 1)}${pad(stampDate.getUTCDate())}T${pad(stampDate.getUTCHours())}${pad(stampDate.getUTCMinutes())}${pad(stampDate.getUTCSeconds())}Z`;

    const lines: string[] = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//FTSDUAENAM TaskPanel//Exam Schedule//ID",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-TIMEZONE:Asia/Jakarta",
      "BEGIN:VTIMEZONE",
      "TZID:Asia/Jakarta",
      "BEGIN:STANDARD",
      "DTSTART:19700101T000000",
      "TZOFFSETFROM:+0700",
      "TZOFFSETTO:+0700",
      "TZNAME:WIB",
      "END:STANDARD",
      "END:VTIMEZONE",
    ];

    filteredExams.forEach((e) => {
      const d = new Date(e.date);
      if (Number.isNaN(d.getTime())) return;
      const wib = getWibParts(d);
      const [startH, startM] = e.startTime.split(/[:.]/).map((n) => parseInt(n, 10) || 0);
      const [endH, endM] = e.endTime.split(/[:.]/).map((n) => parseInt(n, 10) || 0);

      const dateStr = `${wib.year}${pad(wib.month)}${pad(wib.day)}`;
      const dtStart = `${dateStr}T${pad(startH)}${pad(startM)}00`;
      const dtEnd = `${dateStr}T${pad(endH)}${pad(endM)}00`;

      lines.push(
        "BEGIN:VEVENT",
        `UID:ftsd26-exam-${e.id}@ftsduaenam.web.id`,
        `DTSTAMP:${dtstamp}`,
        `SUMMARY:${escapeIcsText(`Ujian ${activeType}: ${e.courseName}`)}`,
        `DESCRIPTION:${escapeIcsText(`Ujian ${activeType} ${e.courseName} (Semester ${e.semester} Kelas ${e.kelas})`)}`,
        `LOCATION:${escapeIcsText(`Ruang ${e.room}`)}`,
        `DTSTART;TZID=Asia/Jakarta:${dtStart}`,
        `DTEND;TZID=Asia/Jakarta:${dtEnd}`,
        "STATUS:CONFIRMED",
        "END:VEVENT",
      );
    });

    lines.push("END:VCALENDAR");
    const safeFileUser = (user?.username || "Mahasiswa").replace(/[^a-zA-Z0-9_-]/g, "_");
    downloadFile(`${lines.join("\r\n")}\r\n`, `Jadwal_${activeType}_${safeFileUser}.ics`);
  };

  return (
    <DashboardFrame>
      <div className="w-full max-w-full min-w-0 space-y-5 pb-16 sm:space-y-6">
        {/* Top Navigation Bar: Scrollable Pills on Mobile */}
        <div className="flex w-full max-w-full min-w-0 flex-col gap-3 border-b border-liquid-border pb-4 dark:border-white/[0.08] sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex w-full max-w-full min-w-0 items-center gap-2 overflow-x-auto pb-0.5 sm:w-auto">
            <Link
              href="/dashboard/schedule"
              className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:border-blue-300 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111318] dark:text-slate-300 dark:hover:bg-[#1B1F27] sm:py-2"
            >
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>Jadwal Kuliah</span>
            </Link>

            <Link
              href="/dashboard/schedule/grand"
              className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:border-blue-300 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111318] dark:text-slate-300 dark:hover:bg-[#1B1F27] sm:py-2"
            >
              <Table className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>Grand Jadwal</span>
            </Link>

            <div className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-amber-500/30 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-800 shadow-sm dark:bg-amber-500/20 dark:text-amber-300 sm:py-2">
              <GraduationCap className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Jadwal UTS / UAS</span>
            </div>
          </div>

          <div className="flex w-full max-w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setShowSyncPanel(!showSyncPanel)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/40 sm:flex-initial"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                  <span>{showSyncPanel ? "Tutup Sinkron" : "Sync Cepat"}</span>
                </button>

                <Link
                  href="/dashboard/admin/settings"
                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-[#161920] dark:text-slate-200"
                  title="Atur Mode Ujian & Sumber Google Sheets"
                >
                  <Settings2 className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span className="hidden sm:inline">Pengaturan</span>
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={handleExportIcs}
              disabled={filteredExams.length === 0}
              className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-[#161920] dark:text-slate-200 dark:hover:bg-slate-700 sm:flex-initial"
              title="Simpan jadwal ujian ke Google Calendar / Apple Calendar"
            >
              <Download className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Export Kalender (.ics)</span>
            </button>
          </div>
        </div>

        {/* Admin Sync Panel Drawer */}
        {showSyncPanel && isAdmin && (
          <div className="w-full max-w-full min-w-0 transition-all duration-200">
            <ExamScheduleSyncPanel defaultProdi={prodi} onSynced={() => void mutate()} />
          </div>
        )}

        {/* Page Header + UTS/UAS Segmented Control */}
        <div className="flex w-full max-w-full min-w-0 flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-liquid-text dark:text-slate-100 sm:text-2xl">
                Jadwal Ujian {activeType}
              </h1>
              <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                {examMode.semesterLabel || "Semester Genap 2025/2026"}
              </span>
              {isOfflineCache && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-[#161920] dark:text-slate-300">
                  <WifiOff className="h-3 w-3" />
                  Mode Offline
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-liquid-text-secondary dark:text-slate-400 sm:text-sm">
              Jadwal resmi pelaksanaan Ujian Tengah &amp; Akhir Semester Fakultas FATISDA UNS.
            </p>
          </div>

          <div className="grid w-full grid-cols-2 rounded-2xl border border-slate-200/80 bg-slate-100 p-1 dark:border-white/10 dark:bg-[#161920] sm:w-auto sm:inline-flex">
            <button
              type="button"
              onClick={() => setActiveType("UTS")}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:py-1.5 ${
                activeType === "UTS"
                  ? "bg-white text-amber-700 shadow-sm dark:bg-[#111318] dark:text-amber-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              UTS (Tengah)
            </button>
            <button
              type="button"
              onClick={() => setActiveType("UAS")}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:py-1.5 ${
                activeType === "UAS"
                  ? "bg-white text-indigo-700 shadow-sm dark:bg-[#111318] dark:text-indigo-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              UAS (Akhir)
            </button>
          </div>
        </div>

        {/* Filter & View Mode Card (Mobile-Responsive, Zero Overflow) */}
        <div className="w-full max-w-full min-w-0 space-y-3.5 rounded-2xl border border-liquid-border bg-white p-3.5 shadow-glass dark:border-white/[0.08] dark:bg-[#111318] sm:p-4">
          <div className="flex w-full max-w-full min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {/* View Scope Toggle */}
            <div className="grid w-full grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-[#161920] sm:w-auto sm:inline-flex">
              <button
                type="button"
                onClick={() => setViewScope("personal")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition sm:py-1.5 ${
                  viewScope === "personal"
                    ? "bg-white text-liquid-accent shadow-sm dark:bg-[#111318] dark:text-blue-400"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400"
                }`}
              >
                <UserCheck className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Jadwal Saya</span>
              </button>
              <button
                type="button"
                onClick={() => setViewScope("all")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition sm:py-1.5 ${
                  viewScope === "all"
                    ? "bg-white text-liquid-accent shadow-sm dark:bg-[#111318] dark:text-blue-400"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400"
                }`}
              >
                <Table className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Semua Ujian</span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative w-full min-w-0 sm:w-64">
              <label htmlFor="exam-search" className="sr-only">
                Cari jadwal atau mata kuliah ujian
              </label>
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                id="exam-search"
                name="examSearch"
                type="text"
                placeholder="Cari mata kuliah, hari, atau ruang..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-8 pr-3 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-1 focus:ring-amber-400 dark:border-white/10 dark:bg-[#161920]/60 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Horizontal Scrollable Filter Pills */}
          <div className="w-full max-w-full min-w-0 space-y-2.5 border-t border-slate-100 pt-3 dark:border-white/[0.08]">
            {viewScope === "all" && (
              <div className="flex w-full max-w-full min-w-0 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                <div className="flex w-full max-w-full min-w-0 items-center gap-2 sm:w-auto">
                  <span className="w-14 shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400 sm:w-auto">
                    Semester:
                  </span>
                  <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      onClick={() => setSelectedSemester("all")}
                      className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        selectedSemester === "all"
                          ? "bg-amber-600 text-white shadow-sm"
                          : "bg-slate-100 text-slate-600 dark:bg-[#161920] dark:text-slate-300"
                      }`}
                    >
                      Semua
                    </button>
                    {SEMESTERS.map((sem) => (
                      <button
                        key={sem}
                        type="button"
                        onClick={() => setSelectedSemester(String(sem))}
                        className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          selectedSemester === String(sem)
                            ? "bg-amber-600 text-white shadow-sm"
                            : "bg-slate-100 text-slate-600 dark:bg-[#161920] dark:text-slate-300"
                        }`}
                      >
                        Sem {sem}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex w-full max-w-full min-w-0 items-center gap-2 sm:w-auto">
                  <span className="w-14 shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400 sm:w-auto">
                    Kelas:
                  </span>
                  <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      onClick={() => setSelectedKelas("all")}
                      className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        selectedKelas === "all"
                          ? "bg-amber-600 text-white shadow-sm"
                          : "bg-slate-100 text-slate-600 dark:bg-[#161920] dark:text-slate-300"
                      }`}
                    >
                      Semua
                    </button>
                    {KELAS_OPTIONS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setSelectedKelas(k)}
                        className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          selectedKelas === k
                            ? "bg-amber-600 text-white shadow-sm"
                            : "bg-slate-100 text-slate-600 dark:bg-[#161920] dark:text-slate-300"
                        }`}
                      >
                        Kls {k}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Agama Filter Row + Jump to Nearest Button */}
            <div className="flex w-full max-w-full min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex w-full max-w-full min-w-0 items-center gap-2 sm:w-auto">
                <span className="w-14 shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400 sm:w-auto">
                  Agama:
                </span>
                <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-xl bg-slate-100/90 p-1 dark:bg-[#161920]/90">
                  {AGAMA_OPTIONS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => handleAgamaChange(item.value)}
                      className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition ${
                        selectedAgama === item.value
                          ? "bg-amber-600 font-bold text-white shadow-sm"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {nearestDayGroup && (
                <button
                  type="button"
                  onClick={handleJumpToNearest}
                  className="inline-flex w-full max-w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 transition hover:bg-amber-500/20 dark:bg-amber-500/20 dark:text-amber-300 sm:w-auto sm:py-1.5"
                >
                  <ArrowDownCircle className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Loncat ke {nearestDayGroup.dayName}, {nearestDayGroup.dateStr}
                  </span>
                </button>
              )}
            </div>
          </div>

          {viewScope === "personal" && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-1.5">
                <span>Filter aktif:</span>
                <strong className="text-slate-800 dark:text-slate-200">
                  Semester {user?.semester ?? 1} · Kelas {user?.kelas ?? "A"} · Agama{" "}
                  {AGAMA_OPTIONS.find((a) => a.value === selectedAgama)?.label ?? selectedAgama}
                </strong>
              </div>
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                {filteredExams.length} mata kuliah ujian
              </span>
            </div>
          )}
        </div>

        {/* 2-Way Exam Guidelines Summary & Rekap Broadcast Bar */}
        {!isLoading && filteredExams.length > 0 && (
          <div className="flex w-full max-w-full min-w-0 flex-col gap-3 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/80 via-white to-amber-50/60 p-3.5 shadow-sm dark:border-emerald-900/50 dark:from-emerald-950/30 dark:via-slate-900 dark:to-amber-950/20 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <ClipboardCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 sm:text-sm">
                    Sistematika &amp; Ketentuan {activeType} ({guidelineFilledCount}/{filteredExams.length} terisi)
                  </p>
                  {canEditCurrentView && (
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      Mode 2-Arah PJ/Admin
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  {canEditCurrentView
                    ? "Klik \"Isi Ketentuan\" di kartu matkul untuk melengkapi bentuk ujian, batasan materi, & perlengkapan kelas."
                    : "Seluruh ketentuan ujian, batasan materi, dan perlengkapan dari PJ Matkul tampil langsung di kartu tiap mata kuliah."}
                </p>
              </div>
            </div>

            <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
              {canEditCurrentView && (
                <button
                  type="button"
                  onClick={() => setShowMasterModal(true)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300/90 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 shadow-sm transition hover:bg-amber-100 active:scale-95 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-900/50 sm:flex-initial"
                >
                  <ClipboardPaste className="h-3.5 w-3.5 shrink-0" />
                  <span>Input Master {activeType}</span>
                </button>
              )}

              <button
                type="button"
                onClick={openRecapBroadcast}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500 active:scale-95 sm:flex-initial"
              >
                <MessageSquareShare className="h-3.5 w-3.5 shrink-0" />
                <span>Rekap &amp; Broadcast WA Kelas</span>
              </button>
            </div>
          </div>
        )}

        {/* Clash Warning Banner if overlapping exams exist */}
        {clashingExamIds.size > 0 && (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50/90 p-4 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            <div>
              <p className="font-bold">Terdeteksi Jadwal Ujian Bentrok!</p>
              <p className="mt-0.5 text-red-700 dark:text-red-300">
                Terdapat {clashingExamIds.size} sesi ujian pada hari dan jam yang beririsan. Mohon
                periksa kelas atau konfirmasi ke akademik jika mengambil mata kuliah lintas
                semester.
              </p>
            </div>
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoading && (
          <div className="space-y-4 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-36 rounded-2xl border border-slate-100 bg-white/70 p-5 dark:border-white/[0.08] dark:bg-[#111318]/70"
              />
            ))}
          </div>
        )}

        {/* Error State */}
        {!isLoading && isError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-8 text-center dark:border-rose-900/50 dark:bg-rose-950/30 sm:p-10">
            <AlertTriangle className="mx-auto h-9 w-9 text-rose-500 dark:text-rose-400" />
            <h3 className="mt-3 text-sm font-bold text-rose-900 dark:text-rose-200">
              Gagal Memuat Jadwal Ujian
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-rose-700 dark:text-rose-300">
              Terjadi kendala saat mengambil jadwal ujian {activeType}. Periksa koneksi lalu coba kembali.
            </p>
            <button
              type="button"
              onClick={() => void mutate()}
              className="mt-4 inline-flex items-center justify-center rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !isError && filteredExams.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/50 p-10 text-center dark:border-white/[0.08] dark:bg-[#111318]/50 sm:p-12">
            <GraduationCap className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
            <h3 className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-100">
              Tidak Ada Jadwal Ujian Ditemukan
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              Tidak ada sesi ujian {activeType} yang cocok dengan filter atau kata kunci pencarian
              kamu.
            </p>
          </div>
        )}

        {/* Grouped Exam Schedule Timeline */}
        {!isLoading && groupedByDate.length > 0 && (
          <div className="w-full max-w-full min-w-0 space-y-5 sm:space-y-6">
            {groupedByDate.map((group) => {
              const isToday = now.toDateString() === group.date.toDateString();
              const activeKelasLabel =
                viewScope === "personal"
                  ? (user?.kelas ?? "A")
                  : selectedKelas !== "all"
                    ? selectedKelas
                    : (group.list[0]?.kelas ?? "A");

              return (
                <section
                  key={group.dateStr}
                  id={group.idSlug}
                  className={`w-full max-w-full min-w-0 scroll-mt-20 rounded-2xl border bg-white p-3.5 shadow-glass transition-all dark:bg-[#111318] sm:p-6 ${
                    isToday
                      ? "border-amber-400/80 ring-1 ring-amber-400/30 dark:border-amber-700"
                      : "border-liquid-border/80 dark:border-white/[0.08]"
                  }`}
                >
                  {/* Day Header */}
                  <div className="flex w-full max-w-full min-w-0 flex-col gap-2.5 border-b border-slate-100 pb-3.5 dark:border-white/[0.08] sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-xs font-extrabold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                        {group.dayName.slice(0, 3)}
                      </div>
                      <div className="min-w-0">
                        <h2 className="flex flex-wrap items-center gap-2 text-sm font-bold text-liquid-text dark:text-slate-100 sm:text-base">
                          <span>
                            {group.dayName}, {group.dateStr}
                          </span>
                          {isToday && (
                            <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              HARI INI
                            </span>
                          )}
                        </h2>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                          {group.list.length} sesi ujian terjadwal
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setBroadcastTarget({
                          kind: "day",
                          mode: "exam",
                          examType: activeType,
                          kelas: activeKelasLabel,
                          dayName: group.dayName,
                          dayNum: group.dayNum,
                          dateStr: group.dateStr,
                          date: group.date,
                          items: group.list.map((item) => ({
                            courseName: item.courseName,
                            startTime: item.startTime,
                            endTime: item.endTime,
                            room: item.room,
                            guideline: toBroadcastGuideline(item.guideline),
                          })),
                        })
                      }
                      className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 sm:w-auto sm:py-1.5"
                    >
                      <MessageSquareShare className="h-3.5 w-3.5 shrink-0" />
                      <span>Broadcast Hari Ini</span>
                    </button>
                  </div>

                  {/* Sessions Grid */}
                  <div className="mt-4 grid w-full max-w-full min-w-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {group.list.map((exam) => {
                      const [startH, startM] = exam.startTime.split(/[:.]/).map(Number);
                      const [endH, endM] = exam.endTime.split(/[:.]/).map(Number);
                      const startDt = new Date(group.date);
                      startDt.setHours(startH || 0, startM || 0, 0, 0);
                      const endDt = new Date(group.date);
                      endDt.setHours(endH || 0, endM || 0, 0, 0);

                      const isOngoing = now >= startDt && now <= endDt;
                      const isPast = endDt.getTime() < now.getTime();
                      const isClash = clashingExamIds.has(exam.id);

                      const minsUntilStart = Math.max(
                        0,
                        Math.round((startDt.getTime() - now.getTime()) / 60000),
                      );
                      const minsRemaining = Math.max(
                        0,
                        Math.round((endDt.getTime() - now.getTime()) / 60000),
                      );

                      return (
                        <div
                          key={exam.id}
                          className={`flex min-w-0 flex-col justify-between rounded-2xl border p-3.5 transition-all duration-200 sm:p-4 ${
                            isClash
                              ? "border-red-300 bg-red-50/30 ring-1 ring-red-300 dark:border-red-800 dark:bg-red-950/20"
                              : isOngoing
                                ? "border-amber-400 bg-amber-50/40 ring-2 ring-amber-400/40 shadow-sm dark:border-amber-700 dark:bg-amber-950/30"
                                : isPast
                                  ? "border-slate-100 bg-slate-50/40 opacity-65 dark:border-white/[0.08] dark:bg-[#161920]/20"
                                  : "border-slate-200/80 bg-white hover:-translate-y-0.5 hover:border-amber-300/70 hover:shadow-md dark:border-white/[0.08] dark:bg-[#111318] dark:hover:border-white/20"
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="min-w-0 flex-1">
                                <h3 className="text-sm font-bold leading-snug text-liquid-text dark:text-slate-100">
                                  {exam.courseName}
                                </h3>
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                                    Sem {exam.semester}
                                  </span>
                                  <span className="rounded-md bg-[#2563EB]/10 px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-blue-300">
                                    Kelas {exam.kelas}
                                  </span>
                                  {isOngoing && (
                                    <span className="animate-pulse rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                      Berlangsung • sisa {minsRemaining} mnt
                                    </span>
                                  )}
                                  {!isOngoing && !isPast && isToday && minsUntilStart <= 180 && (
                                    <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                      Mulai dlm {minsUntilStart} mnt
                                    </span>
                                  )}
                                  {isClash && (
                                    <span className="rounded-md bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:text-red-300">
                                      Bentrok Jam
                                    </span>
                                  )}
                                </div>
                              </div>

                              <span className="shrink-0 rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-[#161920] dark:text-slate-300">
                                {formatExamDuration(exam.startTime, exam.endTime)}
                              </span>
                            </div>
                          </div>

                          {/* Anti-Collision Footer + Exam Readiness Tracker */}
                          <div className="mt-3.5 space-y-2.5 border-t border-slate-100 pt-3 dark:border-white/[0.08]">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <RoomLocationBadge room={exam.room} variant="amber" compact />

                              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                <Clock className="h-3 w-3 text-amber-500" />
                                {exam.startTime} - {exam.endTime} WIB
                              </span>
                            </div>

                            <ExamReadinessStrip
                              compact
                              examId={exam.id}
                              courseName={exam.courseName}
                              vaults={vaults}
                              readinessState={getExamState(exam.id)}
                              onToggleStep={toggleStep}
                              isPast={isPast}
                              onCreateStudyTask={() => setStudyTaskPreset(buildStudyTaskPresetForExam(exam))}
                            />

                            {/* Exam Ketentuan & Batasan Materi Box */}
                            {(() => {
                              const guideline = exam.guideline;
                              const filled = hasFilledExamGuideline(guideline);
                              const natureMeta = guideline ? getExamNatureMeta(guideline.natureType) : null;
                              const isExpanded = Boolean(expandedGuidelineIds[exam.id]);

                              if (!filled) {
                                return (
                                  <div className="rounded-xl border border-dashed border-slate-200/90 bg-slate-50/60 px-3 py-2 text-[11px] text-slate-500 dark:border-white/[0.08] dark:bg-[#161920]/30 dark:text-slate-400">
                                    Belum ada keterangan sifat ujian &amp; batasan materi dari PJ.
                                  </div>
                                );
                              }

                              return (
                                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-[11px] dark:border-white/[0.08] dark:bg-[#161920]/40">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedGuidelineIds((prev) => ({
                                        ...prev,
                                        [exam.id]: !prev[exam.id],
                                      }))
                                    }
                                    aria-expanded={isExpanded}
                                    className="flex w-full items-center justify-between gap-2 text-left"
                                  >
                                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                      <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-200">
                                        <BookOpen className="h-3 w-3 text-amber-500" />
                                        Ketentuan &amp; Materi
                                      </span>
                                      {natureMeta && (
                                        <span
                                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${natureMeta.badgeClass}`}
                                        >
                                          {natureMeta.shortLabel}
                                        </span>
                                      )}
                                    </div>
                                    <ChevronDown
                                      className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                                        isExpanded ? "rotate-180" : ""
                                      }`}
                                    />
                                  </button>

                                  {isExpanded && guideline && (
                                    <div className="mt-2 space-y-1.5 border-t border-slate-200/70 pt-2 text-slate-700 dark:border-white/10 dark:text-slate-300">
                                      {guideline.examFormat && (
                                        <div>
                                          <span className="font-bold text-slate-800 dark:text-slate-100">
                                            Bentuk &amp; Sifat:
                                          </span>{" "}
                                          <span className="whitespace-pre-line">{guideline.examFormat}</span>
                                        </div>
                                      )}
                                      {guideline.materialScope && (
                                        <div>
                                          <span className="font-bold text-slate-800 dark:text-slate-100">
                                            Batasan Materi:
                                          </span>{" "}
                                          <span className="whitespace-pre-line">{guideline.materialScope}</span>
                                        </div>
                                      )}
                                      {guideline.equipmentNotes && (
                                        <div>
                                          <span className="font-bold text-slate-800 dark:text-slate-100">
                                            Catatan / Perlengkapan:
                                          </span>{" "}
                                          <span className="whitespace-pre-line">{guideline.equipmentNotes}</span>
                                        </div>
                                      )}
                                      {guideline.updatedByName && (
                                        <p className="pt-0.5 text-[10px] text-slate-400 dark:text-slate-500">
                                          Diperbarui oleh {guideline.updatedByName}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {canManageTargetScope(viewerScope, exam.prodi, exam.kelas) ? (
                                <button
                                  type="button"
                                  onClick={() => setEditingGuidelineExam(exam)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-900/50"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>
                                    {hasFilledExamGuideline(exam.guideline) ? "Edit Ketentuan" : "Isi Ketentuan"}
                                  </span>
                                </button>
                              ) : (
                                <span />
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setBroadcastTarget({
                                    kind: "single",
                                    mode: "exam",
                                    examType: activeType,
                                    kelas: exam.kelas,
                                    courseName: exam.courseName,
                                    startTime: exam.startTime,
                                    endTime: exam.endTime,
                                    room: exam.room,
                                    dayName: group.dayName,
                                    dayNum: group.dayNum,
                                    dateStr: group.dateStr,
                                    date: group.date,
                                    guideline: toBroadcastGuideline(exam.guideline),
                                  })
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-600 transition hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                              >
                                <MessageSquareShare className="h-3 w-3" />
                                <span>Salin Reminder WA</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
        {studyTaskNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
            {studyTaskNotice}
          </div>
        )}
      </div>

      {broadcastTarget && (
        <WhatsAppBroadcastModal
          target={broadcastTarget}
          onClose={() => setBroadcastTarget(null)}
        />
      )}

      <ExamGuidelineModal
        exam={editingGuidelineExam}
        examType={activeType}
        onClose={() => setEditingGuidelineExam(null)}
        onSaved={() => {
          void mutate();
          void globalMutate((key) => typeof key === "string" && key.startsWith("/api/schedule/exam"));
          setStudyTaskNotice("Ketentuan & batasan materi ujian berhasil diperbarui.");
        }}
      />

      <ExamGuidelineMasterModal
        open={showMasterModal}
        examType={activeType}
        prodi={prodi}
        semester={
          typeof querySemester === "number" ? querySemester : (user?.semester ?? 1)
        }
        kelas={
          (typeof queryKelas === "string" && queryKelas !== "all"
            ? queryKelas
            : user?.kelas ?? "A") as Kelas
        }
        agama={selectedAgama}
        exams={filteredExams}
        onClose={() => setShowMasterModal(false)}
        onSaved={(savedCount, savedType) => {
          if (savedType !== activeType) {
            setActiveType(savedType);
          }
          void mutate();
          void globalMutate((key) => typeof key === "string" && key.startsWith("/api/schedule/exam"));
          setStudyTaskNotice(
            `${savedCount} ketentuan ${savedType} berhasil disimpan sekaligus.`,
          );
        }}
      />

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
    </DashboardFrame>
  );
}
