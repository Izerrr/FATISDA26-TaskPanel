"use client";

import { useState } from "react";
import { useSWRConfig } from "swr";
import { ArrowRight, CalendarRange, CheckCircle2, Loader2, Save, Users } from "lucide-react";
import { useSemester } from "@/components/providers/SemesterProvider";

interface Props {
  initialActiveSemester: number;
  initialPeriodLabel: string;
}

export function SemesterSettingsCard({ initialActiveSemester, initialPeriodLabel }: Props) {
  const { mutate: globalMutate } = useSWRConfig();
  const { refreshPublicSettings } = useSemester();

  const [activeSemester, setActiveSemester] = useState(initialActiveSemester);
  const [periodLabel, setPeriodLabel] = useState(initialPeriodLabel);
  const [saving, setSaving] = useState(false);

  const [fromSem, setFromSem] = useState(1);
  const [toSem, setToSem] = useState(Math.min(8, initialActiveSemester > 1 ? initialActiveSemester : 2));
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [rolloverBusy, setRolloverBusy] = useState(false);

  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleSaveAcademic() {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicSemester: {
            activeSemester,
            periodLabel: periodLabel.trim(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menyimpan semester aktif.");
      }
      await refreshPublicSettings();
      await globalMutate((key) => typeof key === "string" && key.startsWith("/api/settings/public"));
      setNotice({
        type: "success",
        text: `Semester aktif global disimpan ke Semester ${activeSemester} (${periodLabel.trim() || "Periode Aktif"}).`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal menyimpan pengaturan semester.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handlePreviewRollover() {
    setRolloverBusy(true);
    setNotice(null);
    setPreviewCount(null);
    try {
      const res = await fetch("/api/admin/semester-rollover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromSemester: fromSem, toSemester: toSem, dryRun: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menghitung jumlah akun terdampak.");
      }
      setPreviewCount(data.affectedCount ?? 0);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal memuat pratinjau rollover.",
      });
    } finally {
      setRolloverBusy(false);
    }
  }

  async function handleExecuteRollover() {
    if (previewCount === null || previewCount === 0) return;
    setRolloverBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/semester-rollover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromSemester: fromSem, toSemester: toSem, dryRun: false }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menjalankan rollover semester.");
      }
      setPreviewCount(null);
      setNotice({
        type: "success",
        text: data.message || `Berhasil memindahkan akun dari Semester ${fromSem} ke Semester ${toSem}.`,
      });
      await globalMutate("/api/me");
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal menjalankan rollover semester.",
      });
    } finally {
      setRolloverBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-liquid-border bg-white p-5 shadow-glass dark:border-white/[0.08] dark:bg-[#111318]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB]/10 text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-blue-400">
            <CalendarRange className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Periode &amp; Semester Aktif
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Default otomatis untuk user baru (Google UNS &amp; Discord) dan bot Discord. Arsip semester lama tetap aman.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="admin-active-semester" className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Semester Aktif Global
          </label>
          <select
            id="admin-active-semester"
            value={activeSemester}
            onChange={(e) => setActiveSemester(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#2563EB] dark:border-white/10 dark:bg-[#161920] dark:text-slate-100"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
              <option key={s} value={s} className="bg-white text-slate-800 dark:bg-[#161920] dark:text-slate-100">
                Semester {s}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="admin-period-label" className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Label Periode Akademik
          </label>
          <div className="flex gap-2">
            <input
              id="admin-period-label"
              type="text"
              value={periodLabel}
              onChange={(e) => setPeriodLabel(e.target.value)}
              placeholder="Contoh: Genap 2026/2027"
              maxLength={80}
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#2563EB] dark:border-white/10 dark:bg-[#161920] dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleSaveAcademic}
              disabled={saving}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>Simpan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Rollover Massal */}
      <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.08] dark:bg-[#161920]/60">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
          <Users className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-blue-400" />
          <span>Rollover Semester Massal (Aman untuk Kakak Tingkat)</span>
        </div>
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
          Hanya memindahkan akun yang saat ini berada tepat di semester asal — akun yang sudah diset ke semester lain tidak disentuh.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            aria-label="Semester asal"
            value={fromSem}
            onChange={(e) => {
              setFromSem(Number(e.target.value));
              setPreviewCount(null);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
              <option key={s} value={s} className="bg-white text-slate-800 dark:bg-[#161920] dark:text-slate-100">
                Smt {s}
              </option>
            ))}
          </select>

          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />

          <select
            aria-label="Semester tujuan"
            value={toSem}
            onChange={(e) => {
              setToSem(Number(e.target.value));
              setPreviewCount(null);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
              <option key={s} value={s} className="bg-white text-slate-800 dark:bg-[#161920] dark:text-slate-100">
                Smt {s}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handlePreviewRollover}
            disabled={rolloverBusy || fromSem === toSem}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:bg-[#111318] dark:text-slate-200 dark:hover:bg-[#1B1F27]"
          >
            Pratinjau Jumlah User
          </button>

          {previewCount !== null && (
            <button
              type="button"
              onClick={handleExecuteRollover}
              disabled={rolloverBusy || previewCount === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-amber-700 disabled:opacity-50"
            >
              {rolloverBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                Pindahkan {previewCount} User
              </span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`mt-3 flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ${
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}
    </section>
  );
}
