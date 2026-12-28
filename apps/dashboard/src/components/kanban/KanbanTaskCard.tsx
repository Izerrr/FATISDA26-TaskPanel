"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarClock, CheckCircle2, CheckSquare, Clock3, GripVertical, MoreHorizontal, Pencil, Trash2, MessageSquare } from "lucide-react";

import type { Task, TaskStatus } from "@/types";
import { formatCourseCode } from "@/lib/course-code";
import { formatDueDate, getUrgency } from "@/lib/due-date";
import { KANBAN_COLUMNS, KANBAN_META } from "./types";

interface KanbanTaskCardProps {
  task: Task;
  index?: number;
  isDragging?: boolean;
  isJustMoved?: boolean;
  isGhost?: boolean;
  commentCount?: number;
  onSelect?: (task: Task) => void;
  onEdit?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  onMoveStatus?: (task: Task, newStatus: TaskStatus) => void;
}

const statusLabel: Record<TaskStatus, string> = {
  TODO: "Todo",
  WAITING: "Waiting List",
  IN_PROGRESS: "In Progress",
  NEED_REVIEW: "Need Review",
  DONE: "Done",
};

const statusIcon: Record<TaskStatus, typeof Clock3> = {
  TODO: Clock3,
  WAITING: Clock3,
  IN_PROGRESS: Clock3,
  NEED_REVIEW: CalendarClock,
  DONE: CheckCircle2,
};

export function KanbanTaskCard({ task, index, isDragging = false, isJustMoved = false, isGhost = false, commentCount, onSelect, onEdit, onDelete, onMoveStatus }: KanbanTaskCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const StatusIcon = statusIcon[task.status];
  const urgency = getUrgency(task.dueDate, task.status);

  useEffect(() => {
    if (!menuOpen) return;

    function handleGlobalPointerDown(event: MouseEvent | TouchEvent) {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }

    function handleGlobalKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    window.addEventListener("mousedown", handleGlobalPointerDown, true);
    window.addEventListener("touchstart", handleGlobalPointerDown, true);
    window.addEventListener("keydown", handleGlobalKeyDown, true);

    return () => {
      window.removeEventListener("mousedown", handleGlobalPointerDown, true);
      window.removeEventListener("touchstart", handleGlobalPointerDown, true);
      window.removeEventListener("keydown", handleGlobalKeyDown, true);
    };
  }, [menuOpen]);

  if (isGhost) {
    return (
      <article className="relative rounded-2xl border-2 border-dashed border-liquid-accent/40 dark:border-[#2563EB]/40 bg-slate-100/50 dark:bg-[#161920]/40 p-4 opacity-45 shadow-inner select-none pointer-events-none">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-sm font-semibold text-slate-500 dark:text-slate-400 leading-snug">{task.title}</h3>
            {task.course && (
              <p className="mt-1 truncate text-xs text-slate-400 dark:text-slate-500">
                {formatCourseCode(task.course.code, task.course.name)} · {task.course.name}
              </p>
            )}
          </div>
          <span className="shrink-0 rounded-full bg-slate-200/80 dark:bg-[#161920] px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">Sedang digeser...</span>
        </div>
      </article>
    );
  }

  return (
    <article
      onClick={() => onSelect?.(task)}
      className={`group relative rounded-2xl border p-4 transition-all duration-200 cursor-pointer ${menuOpen ? "z-40" : ""} ${
        isDragging
          ? "border-liquid-accent/40 dark:border-[#2563EB]/40 bg-white/95 dark:bg-[#1B1F27] shadow-2xl ring-2 ring-liquid-accent/30 dark:ring-[#2563EB]/30 backdrop-blur-md"
          : isJustMoved
            ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50/20 dark:bg-emerald-950/20 ring-2 ring-emerald-400/80 shadow-md"
            : "border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#161920] shadow-sm hover:border-slate-300 dark:hover:border-white/15 hover:shadow-md hover:-translate-y-0.5"
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <div className="mt-0.5 shrink-0 text-slate-300 dark:text-slate-600 group-hover:text-slate-400 transition-colors hidden sm:block">
            <GripVertical className="h-4 w-4" />
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="break-words text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">{task.title}</h3>

            {task.course && (
              <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                {formatCourseCode(task.course.code, task.course.name)} · {task.course.name}
              </p>
            )}
          </div>
        </div>

        {(onEdit || onDelete || onMoveStatus) && (
          <div ref={menuContainerRef} className="relative shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((prev) => !prev);
              }}
              className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-600 dark:hover:text-slate-200 transition"
              aria-label="Menu Opsi Tugas"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div
                className="absolute right-0 top-8 z-50 w-44 overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1F27] p-1.5 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
              >
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(task);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition"
                  >
                    <Pencil className="h-3.5 w-3.5 text-slate-400" />
                    <span>Edit</span>
                  </button>
                )}

                {onDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(task);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>
                )}

                {onMoveStatus && (
                  <div className="border-t border-slate-100 dark:border-white/[0.08] mt-1 pt-1">
                    <span className="block px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Pindahkan Ke:</span>
                    {KANBAN_COLUMNS.filter((s) => s !== task.status).map((targetStatus) => (
                      <button
                        key={targetStatus}
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onMoveStatus(task, targetStatus);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-liquid-accent dark:hover:text-blue-400 transition-colors"
                      >
                        <span>{KANBAN_META[targetStatus].label}</span>
                        <ArrowRight className="h-3 w-3 opacity-60" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {task.description && <p className="mt-2.5 pl-0 sm:pl-6 line-clamp-3 text-xs leading-5 text-liquid-text-secondary dark:text-slate-400">{task.description}</p>}

      <div className="mt-3.5 flex flex-wrap items-center gap-1.5 sm:gap-2 pl-0 sm:pl-6">
        <span
          className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
            task.scope === "CLASS"
              ? "border-blue-200/60 dark:border-[#2563EB]/30 bg-blue-50/80 text-blue-700 dark:bg-[#2563EB]/15 dark:text-blue-300"
              : task.scope === "GROUP"
                ? "border-indigo-200/60 dark:border-indigo-800/50 bg-indigo-50/80 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
                : "border-violet-200/60 dark:border-violet-800/50 bg-violet-50/80 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"
          }`}
        >
          {task.scope === "CLASS" ? "Kelas" : task.scope === "GROUP" ? "Kelompok" : "Personal"}
        </span>

        {task.scope === "GROUP" && task.members && task.members.length > 0 && (
          <div className="flex items-center -space-x-1.5 overflow-hidden py-0.5" title={`Anggota: ${task.members.map((m) => m.user.name || m.user.username).join(", ")}`}>
            {task.members.slice(0, 4).map((m) => {
              const label = m.user.name || m.user.username;
              return m.user.avatar ? (
                <img
                  key={m.id}
                  src={m.user.avatar}
                  alt={label}
                  className="inline-block h-5 w-5 rounded-full object-cover ring-2 ring-white dark:ring-[#111318]"
                />
              ) : (
                <div
                  key={m.id}
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-[9px] font-bold text-white ring-2 ring-white dark:ring-[#111318]"
                >
                  {label.charAt(0).toUpperCase()}
                </div>
              );
            })}
            {task.members.length > 4 && (
              <div className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700 text-[9px] font-bold text-slate-700 dark:text-slate-200 ring-2 ring-white dark:ring-[#111318]">
                +{task.members.length - 4}
              </div>
            )}
          </div>
        )}

        {task.dueDate && (
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
              urgency === "overdue"
                ? "border-rose-200/60 dark:border-rose-800/60 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 font-bold"
                : urgency === "dueSoon"
                ? "border-amber-200/60 dark:border-amber-800/60 bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                : "border-slate-200/60 dark:border-white/10 bg-slate-100 dark:bg-[#161920] text-slate-600 dark:text-slate-400"
            }`}
          >
            <CalendarClock className="h-3 w-3 shrink-0" />
            <span>{formatDueDate(task.dueDate)}</span>
          </span>
        )}

        {commentCount !== undefined && commentCount > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200/60 dark:border-white/[0.08] bg-slate-100/80 dark:bg-[#161920]/80 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <MessageSquare className="h-3 w-3 shrink-0" />
            {commentCount}
          </span>
        )}

        {task.subtasks && task.subtasks.length > 0 && (() => {
          const doneCount = task.subtasks.filter((s) => s.isDone).length;
          const totalCount = task.subtasks.length;
          const allDone = doneCount === totalCount;
          return (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                allDone
                  ? "border-emerald-200/70 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "border-slate-200/60 bg-slate-100/80 text-slate-600 dark:border-white/[0.08] dark:bg-[#161920]/80 dark:text-slate-400"
              }`}
              title={`${doneCount} dari ${totalCount} sub-tugas selesai`}
            >
              <CheckSquare className="h-3 w-3 shrink-0" />
              <span>
                {doneCount}/{totalCount}
              </span>
            </span>
          );
        })()}
      </div>

      {/* Mobile-Friendly Quick Move Bar (1-tap transition on phone) */}
      {onMoveStatus && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100/90 dark:border-white/[0.08] pt-2.5 pl-0 sm:pl-6 md:hidden" onClick={(e) => e.stopPropagation()}>
          <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">Pindah Status:</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {task.status === "TODO" && (
              <>
                <button
                  type="button"
                  onClick={() => onMoveStatus(task, "WAITING")}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800/60 px-2.5 py-1.5 text-[11px] font-bold text-purple-700 dark:text-purple-300 transition active:scale-95"
                >
                  <span>Waiting List</span>
                </button>
                <button
                  type="button"
                  onClick={() => onMoveStatus(task, "IN_PROGRESS")}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-blue-50 dark:bg-[#2563EB]/15 border border-blue-200 dark:border-[#2563EB]/30 px-2.5 py-1.5 text-[11px] font-bold text-[#1D4ED8] dark:text-blue-300 transition active:scale-95"
                >
                  <span>Kerjakan</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </>
            )}

            {task.status === "WAITING" && (
              <>
                <button
                  type="button"
                  onClick={() => onMoveStatus(task, "IN_PROGRESS")}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-blue-50 dark:bg-[#2563EB]/15 border border-blue-200 dark:border-[#2563EB]/30 px-2.5 py-1.5 text-[11px] font-bold text-[#1D4ED8] dark:text-blue-300 transition active:scale-95"
                >
                  <span>Mulai Kerjakan</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveStatus(task, "DONE")}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 transition active:scale-95"
                >
                  <span>Selesai ✓</span>
                </button>
              </>
            )}

            {task.status === "IN_PROGRESS" && (
              <>
                <button
                  type="button"
                  onClick={() => onMoveStatus(task, "NEED_REVIEW")}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 transition active:scale-95"
                >
                  <span>Review</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveStatus(task, "DONE")}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 transition active:scale-95"
                >
                  <span>Selesai ✓</span>
                </button>
              </>
            )}

            {task.status === "NEED_REVIEW" && (
              <button
                type="button"
                onClick={() => onMoveStatus(task, "DONE")}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 transition active:scale-95"
              >
                <span>Selesai ✓</span>
              </button>
            )}

            {task.status === "DONE" && (
              <button
                type="button"
                onClick={() => onMoveStatus(task, "TODO")}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#161920] border border-slate-200 dark:border-white/10 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 transition active:scale-95"
              >
                <span>↺ Buka Lagi</span>
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

export type { KanbanTaskCardProps };
