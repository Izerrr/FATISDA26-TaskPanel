"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  CheckSquare,
  GitBranch,
  GraduationCap,
  Loader2,
  Moon,
  Search as SearchIcon,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRole } from "@/hooks/useRole";
import { useTheme } from "@/components/providers/ThemeProvider";
import type { Course, Task, TaskStatus } from "@/types";
import { formatCourseCode } from "@/lib/course-code";

const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "Todo",
  WAITING: "Waiting List",
  IN_PROGRESS: "In Progress",
  NEED_REVIEW: "Need Review",
  DONE: "Done",
};

const SCOPE_LABEL: Record<Task["scope"], string> = {
  PERSONAL: "Personal",
  GROUP: "Kelompok",
  CLASS: "Kelas",
};

interface QuickActionItem {
  id: string;
  label: string;
  subLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function GlobalSearch() {
  const { user } = useRole();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ tasks: Task[]; courses: Course[] } | null>(null);
  const [searchError, setSearchError] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [mobileModalOpen, setMobileModalOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [isMac, setIsMac] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
    setIsMac(typeof navigator !== "undefined" && /(Mac|iPhone|iPod|iPad)/i.test(navigator.platform));

    function handleGlobalKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        const isDesktop = typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches;
        if (isDesktop) {
          desktopInputRef.current?.focus();
          desktopInputRef.current?.select();
          setIsOpen(true);
        } else {
          setMobileModalOpen(true);
        }
      } else if (event.key === "Escape") {
        setIsOpen(false);
        setMobileModalOpen(false);
        desktopInputRef.current?.blur();
      }
    }

    function handleClickOutside(event: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    window.addEventListener("keydown", handleGlobalKeyDown);
    window.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    if (mobileModalOpen) {
      const timer = setTimeout(() => mobileInputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
  }, [mobileModalOpen]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setSearchError(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsLoading(true);
      setSearchError(false);
      try {
        const params = new URLSearchParams({ q: trimmed });
        if (user?.prodi) params.set("prodi", user.prodi);
        if (user?.kelas) params.set("kelas", user.kelas);

        const res = await fetch(`/api/search?${params.toString()}`, { signal: controller.signal });
        if (!res.ok) {
          throw new Error("Search failed");
        }
        const data = await res.json();
        setResults(data);
        setActiveIndex(0);
        if (!mobileModalOpen) {
          setIsOpen(true);
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          console.error("Search failed", error);
          setResults(null);
          setSearchError(true);
        }
      } finally {
        setIsLoading(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, user?.prodi, user?.kelas, mobileModalOpen]);

  function closeAll() {
    setIsOpen(false);
    setMobileModalOpen(false);
    setQuery("");
    setResults(null);
    setSearchError(false);
    setActiveIndex(0);
  }

  function handleSelectTask(task: Task) {
    closeAll();
    router.push(`/dashboard/tasks?taskId=${encodeURIComponent(task.id)}`);
  }

  function handleSelectCourse(course: Course) {
    closeAll();
    router.push(`/dashboard/courses/${encodeURIComponent(course.id)}`);
  }

  const quickActions = useMemo<QuickActionItem[]>(
    () => [
      {
        id: "qa-tasks",
        label: "Papan Tugas",
        subLabel: "Lihat semua tugas aktif",
        icon: CheckSquare,
        onSelect: () => {
          closeAll();
          router.push("/dashboard/tasks");
        },
      },
      {
        id: "qa-schedule",
        label: "Jadwal Kuliah",
        subLabel: "Jadwal mingguan kelas",
        icon: CalendarDays,
        onSelect: () => {
          closeAll();
          router.push("/dashboard/schedule");
        },
      },
      {
        id: "qa-exam",
        label: "Jadwal UTS / UAS",
        subLabel: "Jadwal & ketentuan ujian",
        icon: GraduationCap,
        onSelect: () => {
          closeAll();
          router.push("/dashboard/schedule/exam");
        },
      },
      {
        id: "qa-class",
        label: "Ruang Kelas",
        subLabel: "Kelompok & diskusi kelas",
        icon: Users,
        onSelect: () => {
          closeAll();
          router.push("/dashboard/class");
        },
      },
      {
        id: "qa-changelog",
        label: "Changelog",
        subLabel: "Riwayat pembaruan aplikasi",
        icon: GitBranch,
        onSelect: () => {
          closeAll();
          router.push("/dashboard/changelog");
        },
      },
      {
        id: "qa-theme",
        label: theme === "dark" ? "Ganti ke Mode Terang" : "Ganti ke Mode Gelap",
        subLabel: "Ubah tampilan aplikasi",
        icon: theme === "dark" ? Sun : Moon,
        onSelect: () => {
          toggleTheme();
          closeAll();
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme],
  );

  // Flattened list of currently selectable items for keyboard navigation
  const selectableItems = useMemo(() => {
    if (query.trim().length < 2) {
      return quickActions.map((qa) => ({ key: qa.id, run: qa.onSelect }));
    }
    if (!results) return [];
    return [
      ...results.tasks.map((t) => ({ key: `task-${t.id}`, run: () => handleSelectTask(t) })),
      ...results.courses.map((c) => ({ key: `course-${c.id}`, run: () => handleSelectCourse(c) })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, quickActions, results]);

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      if (selectableItems.length === 0) return;
      e.preventDefault();
      if (!isOpen && !mobileModalOpen) setIsOpen(true);
      setActiveIndex((prev) => (prev + 1) % selectableItems.length);
    } else if (e.key === "ArrowUp") {
      if (selectableItems.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + selectableItems.length) % selectableItems.length);
    } else if (e.key === "Enter") {
      if (selectableItems.length === 0) return;
      const target = selectableItems[Math.min(activeIndex, selectableItems.length - 1)];
      if (target) {
        e.preventDefault();
        target.run();
      }
    }
  }

  function renderResultsBody() {
    if (query.trim().length < 2) {
      return (
        <div className="py-2">
          <h3 className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Pintasan Cepat
          </h3>
          <ul>
            {quickActions.map((action, idx) => {
              const Icon = action.icon;
              const isActive = idx === activeIndex;
              return (
                <li key={action.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={action.onSelect}
                    className={`flex w-full items-center gap-3 px-4 py-2 text-left transition-colors ${
                      isActive
                        ? "bg-blue-50 text-[#1D4ED8] dark:bg-[#2563EB]/15 dark:text-blue-300"
                        : "hover:bg-slate-50 dark:hover:bg-[#1B1F27]/70"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {action.label}
                      </p>
                      <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                        {action.subLabel}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-1 border-t border-slate-100 px-4 pt-2 pb-1 text-[10px] text-slate-400 dark:border-white/[0.08]">
            Ketik minimal 2 karakter untuk mencari tugas atau mata kuliah.
          </p>
        </div>
      );
    }

    if (isLoading) {
      return (
        <div className="flex items-center justify-center p-6 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      );
    }

    if (searchError) {
      return (
        <div className="flex flex-col items-center gap-1.5 px-4 py-6 text-center text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-4 w-4" />
          <span>Gagal memuat hasil pencarian. Coba lagi sesaat lagi.</span>
        </div>
      );
    }

    if (!results) return null;

    if (results.tasks.length === 0 && results.courses.length === 0) {
      return (
        <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Tidak ada hasil untuk &ldquo;{query.trim()}&rdquo;
        </div>
      );
    }

    const taskOffset = 0;
    const courseOffset = results.tasks.length;

    return (
      <div className="py-2">
        {results.tasks.length > 0 && (
          <div className="mb-2">
            <h3 className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Tugas</h3>
            <ul className="divide-y divide-slate-100 dark:divide-white/[0.08]">
              {results.tasks.map((task, idx) => {
                const flatIdx = taskOffset + idx;
                const isActive = flatIdx === activeIndex;
                return (
                  <li key={task.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(flatIdx)}
                      onClick={() => handleSelectTask(task)}
                      className={`flex w-full items-start gap-3 px-4 py-2.5 text-left transition-colors ${
                        isActive
                          ? "bg-blue-50 dark:bg-[#2563EB]/15"
                          : "hover:bg-slate-50 dark:hover:bg-[#1B1F27]/60"
                      }`}
                    >
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-liquid-accent" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">{task.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                          <span>{STATUS_LABEL[task.status] ?? task.status}</span>
                          <span>•</span>
                          <span>{SCOPE_LABEL[task.scope] ?? task.scope}</span>
                          {task.course?.code && (
                            <>
                              <span>•</span>
                              <span className="font-semibold text-slate-600 dark:text-slate-300">
                                {formatCourseCode(task.course.code, task.course.name)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {results.courses.length > 0 && (
          <div>
            <h3 className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Mata Kuliah</h3>
            <ul className="divide-y divide-slate-100 dark:divide-white/[0.08]">
              {results.courses.map((course, idx) => {
                const flatIdx = courseOffset + idx;
                const isActive = flatIdx === activeIndex;
                return (
                  <li key={course.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(flatIdx)}
                      onClick={() => handleSelectCourse(course)}
                      className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                        isActive
                          ? "bg-blue-50 dark:bg-[#2563EB]/15"
                          : "hover:bg-slate-50 dark:hover:bg-[#1B1F27]/60"
                      }`}
                    >
                      <BookOpen className="h-4 w-4 shrink-0 text-emerald-500" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">{course.name}</p>
                        <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {formatCourseCode(course.code, course.name)}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {/* Mobile compact search button */}
      <button
        type="button"
        onClick={() => {
          setActiveIndex(0);
          setMobileModalOpen(true);
        }}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/[0.03] text-liquid-text-secondary transition hover:bg-black/[0.06] hover:text-liquid-text active:scale-95 dark:bg-[#161920]/60 dark:text-slate-400 dark:hover:bg-[#1B1F27] dark:hover:text-slate-100 md:hidden"
        aria-label="Cari tugas atau mata kuliah"
        title="Cari tugas atau mata kuliah"
      >
        <SearchIcon className="h-4 w-4" />
      </button>

      {/* Desktop search bar */}
      <div ref={searchContainerRef} className="relative hidden w-full max-w-sm md:block">
        <div className="relative">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <SearchIcon className="h-4 w-4 text-slate-400" />
          </div>
          <input
            ref={desktopInputRef}
            id="global-search-desktop"
            name="globalSearchDesktop"
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-label="Cari tugas atau mata kuliah"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
              setIsOpen(true);
            }}
            onFocus={() => {
              setActiveIndex(0);
              setIsOpen(true);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Cari tugas, mata kuliah..."
            className="block w-full rounded-2xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-14 leading-5 text-slate-900 placeholder-slate-400 transition-colors focus:border-liquid-accent focus:bg-white focus:outline-none focus:ring-1 focus:ring-liquid-accent dark:border-white/10 dark:bg-[#161920]/80 dark:text-slate-100 dark:focus:bg-[#1B1F27] sm:text-xs"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setResults(null);
                setSearchError(false);
                setActiveIndex(0);
                desktopInputRef.current?.focus();
              }}
              className="absolute inset-y-0 right-0 flex cursor-pointer items-center pr-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Bersihkan pencarian"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5">
              <kbd className="inline-flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-400 shadow-sm dark:border-white/10 dark:bg-[#161920] dark:text-slate-500">
                {isMac ? "⌘K" : "Ctrl K"}
              </kbd>
            </div>
          )}
        </div>

        {isOpen && (
          <div className="absolute right-0 z-50 mt-1.5 max-h-96 w-full min-w-[290px] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-white/10 dark:bg-[#111318]">
            {renderResultsBody()}
          </div>
        )}
      </div>

      {/* Mobile Portal Search Modal */}
      {mounted &&
        mobileModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] flex items-start justify-center bg-slate-950/60 p-3 pt-14 backdrop-blur-sm animate-in fade-in duration-150 md:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Pencarian dan pintasan cepat"
              className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-white/[0.08] dark:bg-[#111318]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2 border-b border-slate-100 px-3.5 py-3 dark:border-white/[0.08]">
                <SearchIcon className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  ref={mobileInputRef}
                  id="global-search-mobile"
                  name="globalSearchMobile"
                  type="text"
                  aria-label="Cari tugas atau mata kuliah"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Cari tugas, mata kuliah..."
                  className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 outline-none dark:text-slate-100"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setResults(null);
                      setSearchError(false);
                      setActiveIndex(0);
                      mobileInputRef.current?.focus();
                    }}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1B1F27]"
                    aria-label="Hapus kata kunci"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileModalOpen(false)}
                  className="rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-[#161920] dark:text-slate-300"
                >
                  Tutup
                </button>
              </div>
              <div className="max-h-[65vh] overflow-y-auto">{renderResultsBody()}</div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
