"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BookOpen, ClipboardCheck, Loader2, Save, Sparkles, X } from "lucide-react";
import type { ExamGuideline, ExamNatureType, ExamSchedule, ExamType } from "@/types";
import { EXAM_NATURE_OPTIONS } from "@/lib/schedule/exam/guidelines";

interface ExamGuidelineModalProps {
  exam: ExamSchedule | null;
  examType: ExamType;
  onClose: () => void;
  onSaved: (saved: ExamGuideline | null) => void;
}

export function ExamGuidelineModal({
  exam,
  examType,
  onClose,
  onSaved,
}: ExamGuidelineModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const headingId = useId();
  const formatId = useId();
  const materialId = useId();
  const notesId = useId();

  const [natureType, setNatureType] = useState<ExamNatureType>("OPEN_BOOK");
  const [examFormat, setExamFormat] = useState("");
  const [materialScope, setMaterialScope] = useState("");
  const [equipmentNotes, setEquipmentNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (exam) {
      const existing = exam.guideline;
      setNatureType(existing?.natureType ?? "OPEN_BOOK");
      setExamFormat(existing?.examFormat ?? "");
      setMaterialScope(existing?.materialScope ?? "");
      setEquipmentNotes(existing?.equipmentNotes ?? "");
      setError(null);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [exam]);

  function handleSelectNature(nextNature: ExamNatureType) {
    setNatureType(nextNature);
    const meta = EXAM_NATURE_OPTIONS.find((o) => o.value === nextNature);
    if (!examFormat.trim() && meta?.defaultFormatText) {
      setExamFormat(meta.defaultFormatText);
    }
  }

  function handleFillPendingPreset() {
    setNatureType("PENDING");
    setExamFormat("Menunggu info dari dosen");
    setMaterialScope("Menunggu info dari dosen");
    setEquipmentNotes("Menunggu info dari dosen");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!exam) return;

    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/schedule/exam/guidelines", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: examType,
          prodi: exam.prodi,
          semester: exam.semester,
          kelas: exam.kelas,
          courseName: exam.courseName,
          natureType,
          examFormat: examFormat.trim(),
          materialScope: materialScope.trim(),
          equipmentNotes: equipmentNotes.trim(),
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Gagal menyimpan ketentuan ujian.");
      }

      onSaved(data.guideline ?? null);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan.");
    } finally {
      setSaving(false);
    }
  }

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
      className="m-auto w-[calc(100%-1.5rem)] max-w-xl rounded-2xl border border-slate-200/90 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm dark:border-white/[0.08] dark:bg-[#111318] dark:text-slate-100"
    >
      {exam && (
        <form onSubmit={handleSubmit} className="flex max-h-[88vh] flex-col overflow-hidden">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/[0.08]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 id={headingId} className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  Ketentuan &amp; Batasan Materi {examType}
                </h2>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {exam.courseName} • Kelas {exam.kelas} · Sem {exam.semester}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Tutup modal ketentuan ujian"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#1B1F27] dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
              >
                {error}
              </div>
            )}

            <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <span className="font-semibold">Jadwal &amp; Ruang:</span> {exam.dayName}, {exam.dateStr} |{" "}
              {exam.startTime.replace(":", ".")}–{exam.endTime.replace(":", ".")} WIB | {exam.room}
            </div>

            <fieldset className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <legend className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Sifat Ujian
                </legend>
                <button
                  type="button"
                  onClick={handleFillPendingPreset}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  <Sparkles className="h-3 w-3" />
                  Isi &ldquo;Menunggu info dosen&rdquo;
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {EXAM_NATURE_OPTIONS.map((opt) => {
                  const inputId = `nature-${opt.value}`;
                  const checked = natureType === opt.value;
                  return (
                    <label
                      key={opt.value}
                      htmlFor={inputId}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition ${
                        checked
                          ? "border-amber-500 bg-amber-50 text-amber-900 shadow-sm dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-200"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#111318] dark:text-slate-300 dark:hover:bg-[#1B1F27]"
                      }`}
                    >
                      <input
                        id={inputId}
                        type="radio"
                        name="natureType"
                        value={opt.value}
                        checked={checked}
                        onChange={() => handleSelectNature(opt.value)}
                        className="sr-only"
                      />
                      <span className="truncate">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <label
                htmlFor={formatId}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <BookOpen className="h-3.5 w-3.5 text-amber-500" />
                <span>Bentuk &amp; Sifat Ujian</span>
              </label>
              <textarea
                id={formatId}
                name="examFormat"
                rows={3}
                maxLength={600}
                value={examFormat}
                onChange={(e) => setExamFormat(e.target.value)}
                placeholder="Contoh: Open book / bebas catatan. Alur: pengerjaan pertama 60 mnt → remedial..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-2 focus:ring-amber-400/20 dark:border-white/10 dark:bg-[#161920]/70 dark:text-slate-100 dark:focus:bg-slate-800"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={materialId}
                className="block text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                Batasan Materi
              </label>
              <textarea
                id={materialId}
                name="materialScope"
                rows={3}
                maxLength={1000}
                value={materialScope}
                onChange={(e) => setMaterialScope(e.target.value)}
                placeholder="Contoh: Materi pasca-UTS (Binomial & Poisson masih mungkin keluar sedikit)."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-2 focus:ring-amber-400/20 dark:border-white/10 dark:bg-[#161920]/70 dark:text-slate-100 dark:focus:bg-slate-800"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={notesId}
                className="block text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                Catatan / Perlengkapan
              </label>
              <textarea
                id={notesId}
                name="equipmentNotes"
                rows={4}
                maxLength={1500}
                value={equipmentNotes}
                onChange={(e) => setEquipmentNotes(e.target.value)}
                placeholder="Contoh: Wajib laptop, boleh kalkulator, bebas bawa cheatsheet kertas/buku. Dilarang membawa HP dan jam tangan."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-2 focus:ring-amber-400/20 dark:border-white/10 dark:bg-[#161920]/70 dark:text-slate-100 dark:focus:bg-slate-800"
              />
            </div>

            {exam.guideline?.updatedByName && (
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Terakhir diperbarui oleh <strong>{exam.guideline.updatedByName}</strong>
                {exam.guideline.updatedAt
                  ? ` · ${new Date(exam.guideline.updatedAt).toLocaleString("id-ID", {
                      timeZone: "Asia/Jakarta",
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })} WIB`
                  : ""}
              </p>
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
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Simpan Ketentuan
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
