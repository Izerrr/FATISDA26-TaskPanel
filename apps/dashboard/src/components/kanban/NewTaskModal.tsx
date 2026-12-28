import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Bot, Check, HelpCircle, Loader2, Sparkles, User, Users, UsersRound, X } from "lucide-react";
import type { Course, Role } from "@/types";
import { formatCourseCode, generateCourseCode } from "@/lib/course-code";
import { parseTaskNaturalLanguage, type ParsedTaskResult } from "@/lib/ai-task-parser";
import { getWibParts, toWibInputValue, wibDate } from "@/lib/datetime";
import { useSchedule } from "@/hooks/useSchedule";
import { getNextCourseClassDueDate } from "@/lib/schedule-utils";
import { GroupMemberPicker, type SelectedGroupMember } from "./GroupMemberPicker";

export interface TaskInitialPreset {
  scope?: "PERSONAL" | "GROUP" | "CLASS";
  title?: string;
  description?: string;
  courseId?: string;
  courseName?: string;
  dueDate?: string;
  members?: SelectedGroupMember[];
  autoSplitSubtasks?: boolean;
}

interface Props {
  open: boolean;
  guildId: string;
  courses: Course[];
  roles: Role[] | string[];
  userId?: string;
  user?: {
    prodi?: string | null;
    kelas?: string | null;
  } | null;
  initialPreset?: TaskInitialPreset | null;
  onClose: () => void;
  onCreated: () => Promise<unknown> | void;
}

function matchCourseIdByName(courses: Course[], name?: string): string {
  if (!name) return "";
  const q = name.trim().toLowerCase();
  if (!q) return "";
  const exact = courses.find((c) => c.name.toLowerCase() === q || c.code.toLowerCase() === q);
  if (exact) return exact.id;
  const partial = courses.find((c) => c.name.toLowerCase().includes(q) || q.includes(c.name.toLowerCase()));
  return partial?.id ?? `sched-${encodeURIComponent(name.trim())}`;
}

export function NewTaskModal({ open, guildId, courses, roles, user, userId, initialPreset, onClose, onCreated }: Props) {
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<"MANUAL" | "AI">("MANUAL");

  // Form Fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [courseId, setCourseId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [scope, setScope] = useState<"PERSONAL" | "GROUP" | "CLASS">("PERSONAL");
  const [targetKelas, setTargetKelas] = useState<string>("ALL");
  const [groupMembers, setGroupMembers] = useState<SelectedGroupMember[]>([]);
  const [autoSplitSubtasks, setAutoSplitSubtasks] = useState(false);

  // AI Mode Fields
  const [aiInput, setAiInput] = useState("");
  const [aiParsed, setAiParsed] = useState<ParsedTaskResult | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { schedules } = useSchedule();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (user?.kelas) {
      setTargetKelas(user.kelas);
    }
  }, [user?.kelas]);

  useEffect(() => {
    if (!open || !initialPreset) return;
    setMode("MANUAL");
    setError("");
    if (initialPreset.scope) setScope(initialPreset.scope);
    if (typeof initialPreset.title === "string") setTitle(initialPreset.title);
    if (typeof initialPreset.description === "string") setDescription(initialPreset.description);
    if (initialPreset.courseId) {
      setCourseId(initialPreset.courseId);
    } else if (initialPreset.courseName) {
      setCourseId(matchCourseIdByName(courses, initialPreset.courseName));
    }
    if (typeof initialPreset.dueDate === "string") setDueDate(initialPreset.dueDate);
    if (Array.isArray(initialPreset.members)) {
      setGroupMembers(initialPreset.members);
    }
    setAutoSplitSubtasks(Boolean(initialPreset.autoSplitSubtasks));
  }, [open, initialPreset, courses]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const canCreateClass = roles.some((role) => ["ADMIN", "OWNER", "KETUA_ANGKATAN", "PJ_KELAS", "PJ_MATKUL"].includes(String(role)));

  function setQuickDueDate(daysFromNow: number) {
    const nowWib = getWibParts();
    const target = wibDate(nowWib.year, nowWib.month, nowWib.day + daysFromNow, 23, 59);
    setDueDate(toWibInputValue(target));
  }

  function handleAiParse() {
    if (!aiInput.trim()) {
      setError("Ketik deskripsi tugas yang ingin di-parse.");
      return;
    }

    setError("");
    const parsed = parseTaskNaturalLanguage(aiInput, courses);
    setAiParsed(parsed);

    // Also pre-fill the form state
    setTitle(parsed.title);
    setDescription(parsed.description ?? "");
    setCourseId(parsed.courseId);
    setDueDate(parsed.dueDate);
    // Only overwrite scope if user is still on PERSONAL or text explicitly names group/class
    const hasExplicitGroup = /\b(kelompok|grup|group|tim)\b/i.test(aiInput);
    const hasExplicitClass = /\b(kelas|angkatan|bersama|bareng)\b/i.test(aiInput);
    if (scope === "PERSONAL" || hasExplicitGroup || hasExplicitClass) {
      setScope(parsed.scope);
    }
  }

  function handleApplyAiAndSwitch() {
    if (!aiParsed) return;
    setMode("MANUAL");
  }

  async function handleSubmit(event?: React.FormEvent<HTMLFormElement>) {
    if (event) event.preventDefault();

    if (!title.trim()) {
      setError("Judul tugas wajib diisi.");
      return;
    }

    if (scope === "CLASS" && !canCreateClass) {
      setError("Kamu tidak memiliki izin membuat tugas kelas.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const generatedSubtasks =
        scope === "GROUP" && autoSplitSubtasks && groupMembers.length > 0
          ? groupMembers.map((m) => ({
              title: `Bagian ${(m.name || m.username).trim()}`,
              assigneeId: m.id,
            }))
          : undefined;

      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guildId,
          title: title.trim(),
          description: description.trim() || null,
          courseId: courseId || null,
          dueDate: dueDate || null,
          scope,
          kelas: scope === "CLASS" ? (targetKelas === "ALL" ? null : targetKelas) : null,
          memberIds: scope === "GROUP" ? groupMembers.map((m) => m.id) : undefined,
          subtasks: generatedSubtasks,
          status: "TODO",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Gagal membuat tugas.");
      }

      await onCreated();

      // Reset
      setTitle("");
      setDescription("");
      setCourseId("");
      setDueDate("");
      setScope("PERSONAL");
      setGroupMembers([]);
      setAutoSplitSubtasks(false);
      setAiInput("");
      setAiParsed(null);
      setMode("MANUAL");

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat tugas.");
    } finally {
      setLoading(false);
    }
  }

  const selectedCourse =
    courses.find((c) => c.id === courseId) ||
    (courseId.startsWith("sched-")
      ? (() => {
          const decodedName = decodeURIComponent(courseId.replace(/^sched-/, ""));
          return {
            id: courseId,
            code: generateCourseCode(decodedName),
            name: decodedName,
          };
        })()
      : null);

  const nextCourseClass = courseId ? getNextCourseClassDueDate(schedules, courseId, courses) : null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-200 cursor-pointer overscroll-contain"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-task-modal-title"
        className="relative flex w-full max-w-[460px] flex-col rounded-3xl border border-slate-100 dark:border-white/[0.08] bg-white dark:bg-[#111318] shadow-2xl overflow-hidden max-h-[90vh] my-auto cursor-default"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/[0.08] px-5 py-3.5 bg-slate-50 dark:bg-[#111318]">
          <div>
            <h2 id="new-task-modal-title" className="text-base font-bold text-slate-800 dark:text-white">Tugas Baru</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Pilih mode pengisian manual atau otomatis dengan AI.</p>
          </div>

          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1B1F27] hover:text-slate-700 dark:hover:text-slate-200 transition" aria-label="Tutup">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex border-b border-slate-100 dark:border-white/[0.08] bg-slate-100/60 dark:bg-[#161920]/50 p-1.5 gap-1.5 px-5">
          <button
            type="button"
            onClick={() => setMode("MANUAL")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold transition ${
              mode === "MANUAL"
                ? "bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm border border-slate-200/60 dark:border-slate-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-700/50"
            }`}
          >
            <span>Mode Manual</span>
          </button>

          <button
            type="button"
            onClick={() => setMode("AI")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold transition ${
              mode === "AI" ? "bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-700/50"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Mode AI (Otomatis)</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto overscroll-contain p-5 space-y-3.5 flex-1">
          {error && <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3 text-xs font-medium text-red-600 dark:text-red-400">{error}</div>}

          {mode === "AI" ? (
            /* ================= MODE AI (AUTOMATIC PARSE) ================= */
            <div className="space-y-3.5">
              {/* Scope Selector in Mode AI */}
              <div>
                <label className="label mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">Lingkup Tugas AI</label>
                <div className="grid grid-cols-3 p-1 rounded-2xl bg-slate-100 dark:bg-[#161920]/80 border border-slate-200/70 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setScope("PERSONAL")}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-semibold transition-all ${
                      scope === "PERSONAL" ? "bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>Personal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScope("GROUP")}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-semibold transition-all ${
                      scope === "GROUP" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <UsersRound className="h-3.5 w-3.5" />
                    <span>Kelompok</span>
                  </button>

                  <button
                    type="button"
                    disabled={!canCreateClass}
                    onClick={() => setScope("CLASS")}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-semibold transition-all ${
                      scope === "CLASS" ? "bg-blue-600 text-white shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    } ${!canCreateClass ? "cursor-not-allowed opacity-40" : ""}`}
                    title={!canCreateClass ? "Hanya PJ Kelas/Matkul & Admin" : ""}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Kelas</span>
                  </button>
                </div>

                {scope === "GROUP" && (
                  <div className="mt-2 space-y-2">
                    <GroupMemberPicker selectedMembers={groupMembers} onChange={setGroupMembers} currentUserId={userId} />
                    {groupMembers.length > 0 && (
                      <label className="flex items-center gap-2 rounded-xl border border-indigo-200/70 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/30 px-3 py-2 text-[11px] font-medium text-indigo-900 dark:text-indigo-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoSplitSubtasks}
                          onChange={(e) => setAutoSplitSubtasks(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>Otomatis buat checklist awal per anggota ({groupMembers.length} sub-tugas)</span>
                      </label>
                    )}
                  </div>
                )}

                {scope === "CLASS" && (
                  <div className="mt-2 rounded-2xl border border-blue-200/70 dark:border-[#2563EB]/25 bg-blue-50/60 dark:bg-[#2563EB]/15 p-2.5 space-y-1.5 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-blue-900 dark:text-blue-200">Target Kelas:</span>
                      <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">{targetKelas === "ALL" ? "Semua Kelas di Prodi" : `Khusus Kelas ${targetKelas}`}</span>
                    </div>
                    <div className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-white/80 dark:bg-[#161920] border border-blue-100 dark:border-[#2563EB]/25">
                      {["ALL", "A", "B", "C", "D", "E"].map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setTargetKelas(k)}
                          className={`py-1 rounded-lg text-[11px] sm:text-xs font-bold transition ${targetKelas === k ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"}`}
                        >
                          {k === "ALL" ? (
                            "Semua"
                          ) : (
                            <>
                              <span className="hidden sm:inline">Kls </span>
                              {k}
                            </>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-blue-100 dark:border-[#2563EB]/25 bg-blue-50/70 dark:bg-[#2563EB]/15 p-3.5">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white shadow-sm">
                    <Bot className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-blue-900 dark:text-blue-200">AI Quick Input</p>
                    <p className="mt-0.5 text-[11px] text-[#1D4ED8] dark:text-blue-300 leading-relaxed">Ketik kalimat tugas bebas. AI mendeteksi mata kuliah, deadline, dan judul otomatis.</p>
                  </div>
                </div>
              </div>

              <div>
                <label className="label mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">Kalimat Tugas Kamu</label>
                <textarea
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  rows={3}
                  placeholder="Contoh: fisika krakatau besok senin jam 2 siang"
                  className="w-full resize-none rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#161920] p-3 text-xs outline-none transition focus:border-[#2563EB] focus:bg-white dark:focus:bg-slate-800/90 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              {/* Example Chips */}
              <div>
                <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-1.5">Coba klik contoh:</p>
                <div className="flex flex-wrap gap-1.5">
                  {["Fisika Krakatau besok senin jam 2 siang", "Laporan praktikum alpro jumat jam 23.59", "Kuis matematika diskrit lusa jam 10 pagi"].map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => setAiInput(example)}
                      className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161920] px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:border-blue-400 dark:hover:border-[#2563EB]/50 hover:text-[#1D4ED8] dark:hover:text-blue-300 transition"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleAiParse}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 py-2.5 text-xs font-bold text-white shadow transition hover:opacity-95 active:scale-[0.98]"
              >
                <Sparkles className="h-4 w-4" />
                <span>Analisis & Ekstrak Format AI</span>
              </button>

              {/* Parsed Result Preview */}
              {aiParsed && (
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/40 p-3.5 space-y-2.5 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between border-b border-emerald-100 dark:border-emerald-900/50 pb-2">
                    <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Hasil Format AI:</span>
                    <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Berhasil Diproses</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Judul:</span>
                      <strong className="text-slate-800 dark:text-slate-100">{title}</strong>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Mata Kuliah:</span>
                      <strong className="text-slate-800 dark:text-slate-100">{selectedCourse ? `${formatCourseCode(selectedCourse.code, selectedCourse.name)} · ${selectedCourse.name}` : "Tanpa mata kuliah"}</strong>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Deadline:</span>
                      <strong className="text-slate-800 dark:text-slate-100">{dueDate ? dueDate.replace("T", " ") : "Tidak ditentukan"}</strong>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block mb-0.5">Lingkup Tugas:</span>
                      <div className="inline-flex rounded-lg bg-emerald-100/70 dark:bg-emerald-900/40 p-0.5 border border-emerald-200/60 dark:border-emerald-800/40">
                        <button
                          type="button"
                          onClick={() => setScope("PERSONAL")}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${scope === "PERSONAL" ? "bg-white dark:bg-slate-700 text-[#1D4ED8] dark:text-blue-300 shadow-sm" : "text-slate-600 dark:text-slate-400"}`}
                        >
                          Personal
                        </button>
                        <button
                          type="button"
                          onClick={() => setScope("GROUP")}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${scope === "GROUP" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 dark:text-slate-400"}`}
                        >
                          Kelompok
                        </button>
                        <button
                          type="button"
                          disabled={!canCreateClass}
                          onClick={() => setScope("CLASS")}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${scope === "CLASS" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 dark:text-slate-400 disabled:opacity-40"}`}
                        >
                          Kelas
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2 border-t border-emerald-100 dark:border-emerald-900/50">
                    <button
                      type="button"
                      onClick={handleApplyAiAndSwitch}
                      className="flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161920] py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                    >
                      Edit di Mode Manual
                    </button>

                    <button type="button" onClick={() => handleSubmit()} disabled={loading} className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white shadow transition hover:bg-emerald-700 disabled:opacity-50">
                      {loading ? "Menyimpan..." : "⚡ Langsung Buat Tugas"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ================= MODE MANUAL ================= */
            <form id="manual-task-form" onSubmit={handleSubmit} className="space-y-3.5">
              {/* Sleek Segmented Scope Selector */}
              <div>
                <label className="label mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">Lingkup Tugas</label>
                <div className="grid grid-cols-3 p-1 rounded-2xl bg-slate-100 dark:bg-[#161920]/80 border border-slate-200/70 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setScope("PERSONAL")}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-semibold transition-all ${
                      scope === "PERSONAL" ? "bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>Personal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScope("GROUP")}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-semibold transition-all ${
                      scope === "GROUP" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <UsersRound className="h-3.5 w-3.5" />
                    <span>Kelompok</span>
                  </button>

                  <button
                    type="button"
                    disabled={!canCreateClass}
                    onClick={() => setScope("CLASS")}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-semibold transition-all ${
                      scope === "CLASS" ? "bg-blue-600 text-white shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    } ${!canCreateClass ? "cursor-not-allowed opacity-40" : ""}`}
                    title={!canCreateClass ? "Hanya PJ Kelas/Matkul & Admin" : ""}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Kelas</span>
                  </button>
                </div>

                {scope === "GROUP" && (
                  <div className="mt-2 space-y-2">
                    <GroupMemberPicker selectedMembers={groupMembers} onChange={setGroupMembers} currentUserId={userId} />
                    {groupMembers.length > 0 && (
                      <label className="flex items-center gap-2 rounded-xl border border-indigo-200/70 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/30 px-3 py-2 text-[11px] font-medium text-indigo-900 dark:text-indigo-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoSplitSubtasks}
                          onChange={(e) => setAutoSplitSubtasks(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>Otomatis buat checklist awal per anggota ({groupMembers.length} sub-tugas)</span>
                      </label>
                    )}
                  </div>
                )}

                {scope === "CLASS" && (
                  <div className="mt-2 rounded-2xl border border-blue-200/70 dark:border-[#2563EB]/25 bg-blue-50/60 dark:bg-[#2563EB]/15 p-2.5 space-y-1.5 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-blue-900 dark:text-blue-200">Target Kelas:</span>
                      <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">{targetKelas === "ALL" ? "Semua Kelas di Prodi" : `Khusus Kelas ${targetKelas}`}</span>
                    </div>
                    <div className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-white/80 dark:bg-[#161920] border border-blue-100 dark:border-[#2563EB]/25">
                      {["ALL", "A", "B", "C", "D", "E"].map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setTargetKelas(k)}
                          className={`py-1 rounded-lg text-[11px] sm:text-xs font-bold transition ${targetKelas === k ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"}`}
                        >
                          {k === "ALL" ? (
                            "Semua"
                          ) : (
                            <>
                              <span className="hidden sm:inline">Kls </span>
                              {k}
                            </>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Title */}
              <div>
                <label className="label mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">Judul Tugas *</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  placeholder="Contoh: Laporan Fisika Krakatau"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#161920] p-2.5 text-xs outline-none transition focus:border-[#2563EB] focus:bg-white dark:focus:bg-slate-800/90 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              {/* Course & Due Date */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="label mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">Mata Kuliah</label>
                  <select
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#161920] p-2.5 text-xs outline-none transition focus:border-[#2563EB] text-slate-800 dark:text-slate-100"
                  >
                    <option value="" className="bg-white dark:bg-[#161920] text-slate-800 dark:text-slate-100">
                      Tanpa mata kuliah
                    </option>
                    {courseId && !courses.some((c) => c.id === courseId) && (
                      <option value={courseId} className="bg-white dark:bg-[#161920] text-slate-800 dark:text-slate-100">
                        {courseId.startsWith("sched-") ? decodeURIComponent(courseId.replace(/^sched-/, "")) : courseId}
                      </option>
                    )}
                    {courses.map((course) => (
                      <option key={course.id} value={course.id} className="bg-white dark:bg-[#161920] text-slate-800 dark:text-slate-100">
                        {formatCourseCode(course.code, course.name)} — {course.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">Deadline</label>
                  <input
                    type="datetime-local"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#161920] p-2.5 text-xs outline-none transition focus:border-[#2563EB] text-slate-800 dark:text-slate-100"
                  />
                  {/* Smart Due Date Quick Presets */}
                  <div className="mt-2 flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setQuickDueDate(0)}
                      className="rounded-lg border border-slate-200/90 bg-slate-100/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600 transition hover:border-blue-400 hover:bg-sky-50 hover:text-[#1E40AF] dark:border-white/10 dark:bg-[#161920] dark:text-slate-300 dark:hover:border-[#2563EB]/50 dark:hover:bg-slate-700"
                    >
                      Malam ini 23:59
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickDueDate(1)}
                      className="rounded-lg border border-slate-200/90 bg-slate-100/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600 transition hover:border-blue-400 hover:bg-sky-50 hover:text-[#1E40AF] dark:border-white/10 dark:bg-[#161920] dark:text-slate-300 dark:hover:border-[#2563EB]/50 dark:hover:bg-slate-700"
                    >
                      Besok 23:59
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickDueDate(3)}
                      className="rounded-lg border border-slate-200/90 bg-slate-100/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600 transition hover:border-blue-400 hover:bg-sky-50 hover:text-[#1E40AF] dark:border-white/10 dark:bg-[#161920] dark:text-slate-300 dark:hover:border-[#2563EB]/50 dark:hover:bg-slate-700"
                    >
                      3 Hari Lagi
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickDueDate(7)}
                      className="rounded-lg border border-slate-200/90 bg-slate-100/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600 transition hover:border-blue-400 hover:bg-sky-50 hover:text-[#1E40AF] dark:border-white/10 dark:bg-[#161920] dark:text-slate-300 dark:hover:border-[#2563EB]/50 dark:hover:bg-slate-700"
                    >
                      1 Minggu Lagi
                    </button>
                    {nextCourseClass && (
                      <button
                        type="button"
                        onClick={() => setDueDate(nextCourseClass.dueDateValue)}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8] transition hover:border-blue-400 hover:bg-blue-100 dark:border-[#2563EB]/30 dark:bg-[#2563EB]/15 dark:text-blue-300 dark:hover:bg-[#2563EB]/25"
                      >
                        Sebelum Kelas ({nextCourseClass.dayLabel} {nextCourseClass.startTime})
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="label mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">Deskripsi / Catatan Tambahan</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Detail tugas atau instruksi pengerjaan..."
                  className="w-full resize-none rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#161920] p-2.5 text-xs outline-none transition focus:border-[#2563EB] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        {mode === "MANUAL" && (
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#111318] px-5 py-3">
            <button type="button" onClick={onClose} className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#1B1F27] transition">
              Batal
            </button>

            <button
              type="submit"
              form="manual-task-form"
              disabled={loading}
              className="flex items-center gap-2 rounded-xl bg-liquid-accent px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1E40AF] disabled:opacity-50 active:scale-95"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{loading ? "Menyimpan..." : "Simpan Tugas"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
