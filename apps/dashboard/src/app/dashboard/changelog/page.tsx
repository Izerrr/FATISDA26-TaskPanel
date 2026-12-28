"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, GitBranch, Sparkles, Palette, Wrench, ShieldCheck } from "lucide-react";
import { DashboardFrame } from "@/components/dashboard/DashboardFrame";
import { APP_VERSION, CHANGELOG_ENTRIES, type ChangelogCategory } from "@/lib/changelog";

type FilterValue = "all" | ChangelogCategory;

const CATEGORY_META: Record<
  ChangelogCategory,
  { label: string; icon: React.ComponentType<{ className?: string }>; badgeClass: string }
> = {
  feature: {
    label: "Fitur",
    icon: Sparkles,
    badgeClass: "border-blue-200 bg-blue-50 text-[#1D4ED8] dark:border-[#2563EB]/30 dark:bg-[#2563EB]/15 dark:text-blue-300",
  },
  ui: {
    label: "Tampilan",
    icon: Palette,
    badgeClass: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300",
  },
  fix: {
    label: "Perbaikan",
    icon: Wrench,
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  infra: {
    label: "Infra",
    icon: ShieldCheck,
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
  },
};

const FILTERS: Array<{ value: FilterValue; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "feature", label: "Fitur" },
  { value: "ui", label: "Tampilan" },
  { value: "fix", label: "Perbaikan" },
  { value: "infra", label: "Infra" },
];

export default function ChangelogPage() {
  const [filter, setFilter] = useState<FilterValue>("all");

  const filteredEntries = useMemo(() => {
    if (filter === "all") return CHANGELOG_ENTRIES;
    return CHANGELOG_ENTRIES.map((entry) => ({
      ...entry,
      highlights: entry.highlights.filter((item) => item.category === filter),
    })).filter((entry) => entry.highlights.length > 0);
  }, [filter]);

  return (
    <DashboardFrame>
      <div className="space-y-5">
        {/* Header */}
        <section className="relative overflow-hidden rounded-2xl border border-liquid-border bg-white p-5 shadow-glass dark:border-white/[0.08] dark:bg-[#111318]">
          <div className="bg-dot-matrix-subtle pointer-events-none absolute inset-0 opacity-70 dark:opacity-50" />
          <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-liquid-text-secondary transition hover:text-liquid-accent dark:text-slate-400 dark:hover:text-blue-400"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali ke Overview</span>
              </Link>
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-liquid-text dark:text-slate-100">
                  Changelog
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#1D4ED8] dark:border-[#2563EB]/30 dark:bg-[#2563EB]/15 dark:text-blue-300">
                  <GitBranch className="h-3 w-3" />
                  {APP_VERSION}
                </span>
              </div>
              <p className="mt-1 text-sm text-liquid-text-secondary dark:text-slate-400">
                Catatan pembaruan fitur, tampilan, dan perbaikan pada TaskPanel.
              </p>
            </div>

            {/* Category Filters */}
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((item) => {
                const active = filter === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setFilter(item.value)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-[#1D4ED8] bg-[#1D4ED8] text-white dark:border-[#2563EB] dark:bg-[#2563EB]"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#161920] dark:text-slate-300 dark:hover:bg-[#1B1F27]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Entries Timeline */}
        <section className="space-y-4">
          {filteredEntries.length === 0 ? (
            <div className="rounded-2xl border border-liquid-border bg-white p-8 text-center text-sm text-liquid-text-secondary dark:border-white/[0.08] dark:bg-[#111318] dark:text-slate-400">
              Belum ada catatan untuk kategori ini.
            </div>
          ) : (
            filteredEntries.map((entry) => (
              <article
                key={entry.version}
                className="rounded-2xl border border-liquid-border bg-white p-5 shadow-glass dark:border-white/[0.08] dark:bg-[#111318]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-white/[0.08]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-lg bg-[#1D4ED8] px-2.5 py-1 text-xs font-bold text-white dark:bg-[#2563EB]">
                      {entry.version}
                    </span>
                    <h2 className="text-base font-bold text-liquid-text dark:text-slate-100">
                      {entry.title}
                    </h2>
                  </div>
                  <time className="text-xs font-medium text-liquid-text-secondary dark:text-slate-400">
                    {entry.date}
                  </time>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-liquid-text-secondary dark:text-slate-400">
                  {entry.summary}
                </p>

                <ul className="mt-4 space-y-2.5">
                  {entry.highlights.map((highlight, idx) => {
                    const meta = CATEGORY_META[highlight.category];
                    const Icon = meta.icon;
                    return (
                      <li
                        key={`${entry.version}-${idx}`}
                        className="flex flex-col gap-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-white/[0.06] dark:bg-[#161920] sm:flex-row sm:items-start sm:gap-3"
                      >
                        <span
                          className={`inline-flex w-fit shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          <Icon className="h-3 w-3" />
                          {meta.label}
                        </span>
                        <span className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 sm:text-sm">
                          {highlight.text}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </article>
            ))
          )}
        </section>
      </div>
    </DashboardFrame>
  );
}
