"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  Bot,
  CalendarOff,
  CheckCircle2,
  Loader2,
  Plus,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import {
  BOT_TARGET_OPTIONS,
  DEFAULT_BOT_CONTROL_CONFIG,
  type BotControlConfig,
  type BotHeartbeat,
  type PresenceOverrideType,
} from "@/lib/bot-control";

const DAY_CHIPS = [
  { value: 1, label: "Sen" },
  { value: 2, label: "Sel" },
  { value: 3, label: "Rab" },
  { value: 4, label: "Kam" },
  { value: 5, label: "Jum" },
  { value: 6, label: "Sab" },
  { value: 7, label: "Min" },
];

export function BotControlPanel() {
  const [config, setConfig] = useState<BotControlConfig>(DEFAULT_BOT_CONTROL_CONFIG);
  const [heartbeat, setHeartbeat] = useState<BotHeartbeat | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/bot-control", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data?.success && data.config) {
          setConfig(data.config);
          setHeartbeat(data.heartbeat ?? null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSave() {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/bot-control", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menyimpan konfigurasi bot.");
      }
      setConfig(data.config);
      setNotice({ type: "success", text: data.message });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal menyimpan konfigurasi bot.",
      });
    } finally {
      setSaving(false);
    }
  }

  function toggleDay(day: number) {
    setConfig((prev) => {
      const exists = prev.notifiers.morningBriefing.activeDays.includes(day);
      const next = exists
        ? prev.notifiers.morningBriefing.activeDays.filter((d) => d !== day)
        : [...prev.notifiers.morningBriefing.activeDays, day].sort((a, b) => a - b);
      return {
        ...prev,
        notifiers: {
          ...prev.notifiers,
          morningBriefing: { ...prev.notifiers.morningBriefing, activeDays: next },
        },
      };
    });
  }

  function toggleTarget(key: string) {
    setConfig((prev) => {
      const exists = prev.enabledTargets.includes(key);
      return {
        ...prev,
        enabledTargets: exists
          ? prev.enabledTargets.filter((k) => k !== key)
          : [...prev.enabledTargets, key],
      };
    });
  }

  function addHolidayDate() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
    setConfig((prev) => ({
      ...prev,
      holidayMode: {
        ...prev.holidayMode,
        dates: Array.from(new Set([...prev.holidayMode.dates, newDate])).sort(),
      },
    }));
    setNewDate("");
  }

  function removeHolidayDate(dateStr: string) {
    setConfig((prev) => ({
      ...prev,
      holidayMode: {
        ...prev.holidayMode,
        dates: prev.holidayMode.dates.filter((d) => d !== dateStr),
      },
    }));
  }

  const isBotOnline = heartbeat
    ? Date.now() - new Date(heartbeat.onlineAt).getTime() < 5 * 60 * 1000
    : false;

  if (loading) {
    return (
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 dark:border-white/[0.08] dark:bg-[#111318]">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-[#161920]" />
      </section>
    );
  }

  return (
    <section className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-white/[0.08] dark:bg-[#111318] sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB]/10 text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-blue-400">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white sm:text-base">
                Kontrol Bot Discord (Mode Libur &amp; Notifier)
              </h2>
              {heartbeat && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    isBotOnline
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-slate-100 text-slate-500 dark:bg-[#161920] dark:text-slate-400"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${isBotOnline ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
                  {isBotOnline ? `Online · ${heartbeat.pingMs}ms · v${heartbeat.version}` : "Menunggu heartbeat"}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Atur libur, jadwal briefing, alert kuliah/ujian, welcome, dan status bot langsung dari web tanpa restart VPS.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#1E40AF] disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          <span>{saving ? "Menyimpan..." : "Simpan Kontrol Bot"}</span>
        </button>
      </div>

      {/* Mode Libur */}
      <div
        className={`rounded-2xl border p-4 transition-colors ${
          config.holidayMode.enabled
            ? "border-amber-300 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/25"
            : "border-slate-200/80 bg-slate-50/60 dark:border-white/[0.08] dark:bg-[#161920]/50"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CalendarOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Mode Libur (Hentikan Briefing &amp; Pengingat Kuliah)</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Saat aktif, bot tidak mengirim Morning Briefing maupun alert kuliah/ujian berikutnya.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.holidayMode.enabled}
            onClick={() =>
              setConfig((p) => ({
                ...p,
                holidayMode: { ...p.holidayMode, enabled: !p.holidayMode.enabled },
              }))
            }
            className={`relative h-6 w-11 shrink-0 rounded-full transition ${
              config.holidayMode.enabled ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-700"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                config.holidayMode.enabled ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            type="text"
            value={config.holidayMode.reason}
            onChange={(e) => setConfig((p) => ({ ...p, holidayMode: { ...p.holidayMode, reason: e.target.value } }))}
            placeholder="Alasan libur (mis. Libur Semester)"
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
          />
          <input
            type="date"
            aria-label="Tanggal mulai libur"
            value={config.holidayMode.startDate ?? ""}
            onChange={(e) => setConfig((p) => ({ ...p, holidayMode: { ...p.holidayMode, startDate: e.target.value || null } }))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
          />
          <input
            type="date"
            aria-label="Tanggal selesai libur"
            value={config.holidayMode.endDate ?? ""}
            onChange={(e) => setConfig((p) => ({ ...p, holidayMode: { ...p.holidayMode, endDate: e.target.value || null } }))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 outline-none dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
          />
          <button
            type="button"
            onClick={addHolidayDate}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#111318] dark:text-slate-200 dark:hover:bg-[#1B1F27]"
          >
            <Plus className="h-3 w-3" /> Tambah Tanggal Merah
          </button>
          <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={config.holidayMode.pauseDeadlinesDuringHoliday}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  holidayMode: { ...p.holidayMode, pauseDeadlinesDuringHoliday: e.target.checked },
                }))
              }
              className="rounded border-slate-300 text-[#1D4ED8]"
            />
            Ikut jeda pengingat deadline
          </label>
        </div>

        {config.holidayMode.dates.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {config.holidayMode.dates.map((d) => (
              <span
                key={d}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800/60 dark:bg-[#111318] dark:text-amber-300"
              >
                {d}
                <button type="button" onClick={() => removeHolidayDate(d)} aria-label={`Hapus ${d}`}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Notifier & Schedule */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-white/[0.08] dark:bg-[#161920]/40 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
            <Bell className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-blue-400" />
            <span>Saklar Notifier Otomatis</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {(
              [
                ["morningBriefing", "Morning Briefing", config.notifiers.morningBriefing.enabled],
                ["nextClassAlert", "Alert Kuliah (~30m)", config.notifiers.nextClassAlert],
                ["nextExamAlert", "Alert Ujian (~30m)", config.notifiers.nextExamAlert],
                ["deadlineH24", "Deadline H-24", config.notifiers.deadlineH24],
                ["deadlineH6", "Deadline H-6", config.notifiers.deadlineH6],
                ["welcomeMessage", "Welcome Member", config.features.welcomeMessage],
                ["greetingAutoReply", "Auto-Reply Sapaan", config.features.greetingAutoReply],
              ] as const
            ).map(([key, label, checked]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 dark:border-white/[0.08] dark:bg-[#111318] dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    const val = e.target.checked;
                    setConfig((p) => {
                      if (key === "morningBriefing") {
                        return { ...p, notifiers: { ...p.notifiers, morningBriefing: { ...p.notifiers.morningBriefing, enabled: val } } };
                      }
                      if (key === "welcomeMessage" || key === "greetingAutoReply") {
                        return { ...p, features: { ...p.features, [key]: val } };
                      }
                      return { ...p, notifiers: { ...p.notifiers, [key]: val } };
                    });
                  }}
                  className="rounded border-slate-300 text-[#1D4ED8]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label htmlFor="bot-briefing-time" className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Jam Briefing WIB:
            </label>
            <input
              id="bot-briefing-time"
              type="time"
              value={config.notifiers.morningBriefing.timeWib}
              onChange={(e) =>
                setConfig((p) => ({
                  ...p,
                  notifiers: {
                    ...p.notifiers,
                    morningBriefing: { ...p.notifiers.morningBriefing, timeWib: e.target.value },
                  },
                }))
              }
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
            />
            <div className="flex flex-wrap gap-1">
              {DAY_CHIPS.map((d) => {
                const active = config.notifiers.morningBriefing.activeDays.includes(d.value);
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => toggleDay(d.value)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                      active
                        ? "bg-[#1D4ED8] text-white"
                        : "border border-slate-200 bg-white text-slate-500 dark:border-white/10 dark:bg-[#111318] dark:text-slate-400"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Target Kelas & Presence */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-white/[0.08] dark:bg-[#161920]/40 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
            <Sparkles className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-blue-400" />
            <span>Target Kelas Aktif &amp; Status Bot</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {BOT_TARGET_OPTIONS.map((t) => {
              const active = config.enabledTargets.includes(t.key);
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => toggleTarget(t.key)}
                  className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                    active
                      ? "bg-[#2563EB] text-white shadow-sm"
                      : "border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-white/10 dark:bg-[#111318] dark:text-slate-400 dark:hover:bg-[#1B1F27]"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-1.5">
            <label htmlFor="bot-presence-text" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Override Status Discord (kosongkan untuk rotasi normal)
            </label>
            <div className="flex gap-2">
              <select
                value={config.presence.overrideType}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    presence: { ...p.presence, overrideType: e.target.value as PresenceOverrideType },
                  }))
                }
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
              >
                <option value="Watching">Watching</option>
                <option value="Playing">Playing</option>
                <option value="Listening">Listening</option>
                <option value="Competing">Competing</option>
              </select>
              <input
                id="bot-presence-text"
                type="text"
                maxLength={100}
                value={config.presence.overrideText ?? ""}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    presence: { ...p.presence, overrideText: e.target.value || null },
                  }))
                }
                placeholder="Mis: Libur Semester"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
              />
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ${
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
