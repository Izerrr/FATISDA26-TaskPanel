"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Loader2,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import type { ExamSchedule, ExamType, Kelas, Prodi } from "@/types";
import { useExamSchedule } from "@/hooks/useExamSchedule";
import {
  PRODI_DISPLAY_LABELS,
  detectRecapExamTypeFromText,
  getExamNatureMeta,
  parseMasterExamGuidelinesText,
} from "@/lib/schedule/exam/guidelines";
import { generateExamRecapBroadcast } from "@/lib/whatsapp-broadcast";

interface ExamGuidelineMasterModalProps {
  open: boolean;
  examType: ExamType;
  prodi: Prodi;
  semester: number;
  kelas: Kelas;
  agama?: string;
  exams: ExamSchedule[];
  onClose: () => void;
  onSaved: (count: number, savedType: ExamType) => void;
}

export function ExamGuidelineMasterModal({
  open,
  examType,
  prodi,
  semester,
  kelas,
  agama,
  exams: currentTabExams,
  onClose,
  onSaved,
}: ExamGuidelineMasterModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const headingId = useId();
  const textareaId = useId();

  const [targetType, setTargetType] = useState<ExamType>(examType);
  const [drafts, setDrafts] = useState<Record<ExamType, string>>({ UTS: "", UAS: "" });
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync active modal tab when opening from UTS/UAS page view
  useEffect(() => {
    if (open) {
      setTargetType(examType);
      setError(null);
    }
  }, [open, examType]);

  // Fetch targetType's schedule independently when modal is on the other exam tab
  const { exams: otherTypeExams } = useExamSchedule({
    prodi,
    semester,
    kelas,
    agama,
    type: targetType,
  });

  const activeExams = targetType === examType ? currentTabExams : otherTypeExams;
  const rawText = drafts[targetType];

  const setRawText = (next: string) => {
    setDrafts((prev) => ({ ...prev, [targetType]: next }));
  };

  const detectedTextType = useMemo(
    () => detectRecapExamTypeFromText(rawText),
    [rawText],
  );
  const isTypeMismatch = Boolean(detectedTextType && detectedTextType !== targetType);

  const availableCourses = useMemo(
    () => Array.from(new Set(activeExams.map((e) => e.courseName))),
    [activeExams],
  );

  const parsedItems = useMemo(
    () => parseMasterExamGuidelinesText(rawText, availableCourses),
    [rawText, availableCourses],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Automatically check parsed entries that contain actual content whenever text or tab changes
  useEffect(() => {
    const next = new Set<number>();
    parsedItems.forEach((item, i) => {
      if (
        item.examFormat.trim() ||
        item.materialScope.trim() ||
        item.equipmentNotes.trim()
      ) {
        next.add(i);
      }
    });
    setSelectedIndices(next);
  }, [parsedItems]);

  function handleLoadCurrentTemplate() {
    const sorted = [...activeExams].sort((a, b) => {
      const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return a.startTime.localeCompare(b.startTime);
    });

    const templateText = generateExamRecapBroadcast({
      examType: targetType,
      prodiLabel: PRODI_DISPLAY_LABELS[prodi] ?? prodi,
      kelas,
      purpose: "pj_collect",
      emptyMode: "blank",
      items: sorted.map((item) => ({
        courseName: item.courseName,
        dayName: item.dayName,
        dateStr: item.dateStr,
        startTime: item.startTime,
        endTime: item.endTime,
        room: item.room,
        guideline: item.guideline
          ? {
              natureLabel: getExamNatureMeta(item.guideline.natureType).shortLabel,
              examFormat: item.guideline.examFormat,
              materialScope: item.guideline.materialScope,
              equipmentNotes: item.guideline.equipmentNotes,
            }
          : null,
      })),
    });

    setRawText(templateText);
  }

  function handleSwitchWithDraft(nextType: ExamType) {
    if (nextType === targetType) return;
    if (isTypeMismatch && !drafts[nextType].trim() && rawText.trim()) {
      const movingText = rawText;
      setDrafts((prev) => ({ ...prev, [targetType]: "", [nextType]: movingText }));
    }
    setTargetType(nextType);
    setError(null);
  }

  function toggleRow(idx: number) {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const chosen = parsedItems.filter((_, idx) => selectedIndices.has(idx));
    if (chosen.length === 0) {
      setError("Paste pesan rekap lalu pilih minimal 1 mata kuliah yang berisi ketentuan.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/schedule/exam/guidelines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: targetType,
          prodi,
          semester,
          kelas,
          items: chosen.map((item) => ({
            courseName: item.matchedCourseName ?? item.courseName,
            natureType: item.natureType,
            examFormat: item.examFormat,
            materialScope: item.materialScope,
            equipmentNotes: item.equipmentNotes,
          })),
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Gagal menyimpan rekap master ketentuan ${targetType}.`);
      }

      onSaved(data.count ?? chosen.length, targetType);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan batch.");
    } finally {
      setSaving(false);
    }
  }

  const checkedCount = selectedIndices.size;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !saving) {
          onClose();
        }
      }}
      className="m-auto w-[calc(100%-1.25rem)] max-w-3xl rounded-2xl border border-slate-200/90 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm dark:border-white/[0.08] dark:bg-[#111318] dark:text-slate-100"
    >
      {open && (
        <form onSubmit={handleSubmit} className="flex max-h-[90vh] flex-col overflow-hidden">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/[0.08]">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  targetType === "UAS"
                    ? "bg-indigo-500/15 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300"
                    : "bg-amber-500/15 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300"
                }`}
              >
                <ClipboardPaste className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 id={headingId} className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  Input Master Sistematika {targetType} (Terpisah UTS &amp; UAS)
                </h2>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {PRODI_DISPLAY_LABELS[prodi] ?? prodi} • Semester {semester} · Kelas {kelas}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Tutup modal input master"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#1B1F27] dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {/* Explicit UTS vs UAS Tab Separation */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200/80 bg-slate-100 p-1 dark:border-white/10 dark:bg-[#161920]">
              <button
                type="button"
                onClick={() => handleSwitchWithDraft("UTS")}
                disabled={saving}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                  targetType === "UTS"
                    ? "bg-white text-amber-700 shadow-sm dark:bg-[#111318] dark:text-amber-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                Input Master UTS (Tengah Semester)
              </button>
              <button
                type="button"
                onClick={() => handleSwitchWithDraft("UAS")}
                disabled={saving}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                  targetType === "UAS"
                    ? "bg-white text-indigo-700 shadow-sm dark:bg-[#111318] dark:text-indigo-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                Input Master UAS (Akhir Semester)
              </button>
            </div>

            {isTypeMismatch && detectedTextType && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Judul pesan terdeteksi untuk <strong>{detectedTextType}</strong>, sedangkan kamu
                    sedang di tab <strong>{targetType}</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSwitchWithDraft(detectedTextType)}
                  className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-amber-700"
                >
                  Pindah ke Master {detectedTextType}
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
              >
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={textareaId}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <FileText className="h-3.5 w-3.5 text-amber-500" />
                <span>Paste Pesan Rekap {targetType} (Semua Matkul)</span>
              </label>

              <button
                type="button"
                onClick={handleLoadCurrentTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300"
              >
                <Sparkles className="h-3 w-3" />
                Muat Template {targetType} Saat Ini
              </button>
            </div>

            <textarea
              id={textareaId}
              name="masterExamInput"
              rows={9}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Paste pesan rekap ${targetType} format seperti:\n*1. Statistika & Probabilitas*\n- Jadwal & Ruang: ...\n- Bentuk & Sifat Ujian: Open book...\n- Batasan Materi: ...\n- Catatan / Perlengkapan: ...`}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 font-mono text-[11px] leading-relaxed text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-2 focus:ring-amber-400/20 dark:border-white/10 dark:bg-[#161920]/70 dark:text-slate-100 dark:focus:bg-slate-800"
            />

            {parsedItems.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span>
                    Preview {targetType} ({parsedItems.length} matkul terdeteksi · {checkedCount}{" "}
                    akan disimpan)
                  </span>
                </div>

                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {parsedItems.map((item, idx) => {
                    const checked = selectedIndices.has(idx);
                    const natureMeta = getExamNatureMeta(item.natureType);
                    const checkboxId = `master-item-${targetType}-${idx}`;

                    return (
                      <div
                        key={`${targetType}-${item.index}-${item.courseName}`}
                        className={`rounded-xl border p-3 text-xs transition ${
                          checked
                            ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                            : "border-slate-200/80 bg-slate-50/50 opacity-70 dark:border-white/[0.08] dark:bg-[#161920]/30"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            id={checkboxId}
                            name={`selectCourse-${targetType}-${idx}`}
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRow(idx)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <label
                                htmlFor={checkboxId}
                                className="cursor-pointer font-bold text-slate-900 dark:text-slate-100"
                              >
                                {item.index}. {item.courseName}
                              </label>
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${natureMeta.badgeClass}`}
                              >
                                {natureMeta.shortLabel}
                              </span>
                              {item.matchedCourseName ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Cocok jadwal {targetType}
                                </span>
                              ) : (
                                <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-[#161920] dark:text-slate-400">
                                  Disimpan ke {targetType}
                                </span>
                              )}
                            </div>

                            <div className="space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                              {item.examFormat && (
                                <p>
                                  <strong className="text-slate-800 dark:text-slate-100">Sifat:</strong>{" "}
                                  {item.examFormat}
                                </p>
                              )}
                              {item.materialScope && (
                                <p>
                                  <strong className="text-slate-800 dark:text-slate-100">Materi:</strong>{" "}
                                  {item.materialScope}
                                </p>
                              )}
                              {item.equipmentNotes && (
                                <p className="whitespace-pre-line">
                                  <strong className="text-slate-800 dark:text-slate-100">
                                    Catatan:
                                  </strong>{" "}
                                  {item.equipmentNotes}
                                </p>
                              )}
                              {!item.examFormat && !item.materialScope && !item.equipmentNotes && (
                                <p className="italic text-slate-400">
                                  Kosong (tidak dicentang agar data {targetType} yang ada tidak
                                  tertimpa)
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5 dark:border-white/[0.08] dark:bg-[#111318]/90 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-white/10 dark:bg-[#161920] dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || checkedCount === 0}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm transition disabled:opacity-50 ${
                targetType === "UAS"
                  ? "bg-indigo-600 hover:bg-indigo-700"
                  : "bg-amber-600 hover:bg-amber-700"
              }`}
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Simpan Master {targetType} ({checkedCount} Matkul)
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
