"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, BarChart3, Check, CheckCircle2, Clock3, Flame, ListTodo, Loader2, TrendingUp } from "lucide-react";
import type { Course, Schedule, Task, User } from "@/types";
import { formatWib } from "@/lib/datetime";
import { formatCourseCode } from "@/lib/course-code";
import { OverviewSchedule } from "./OverviewSchedule";
import { OverviewExam } from "./OverviewExam";
import { OverviewClassGroups } from "./OverviewClassGroups";
import { TaskDetailModal } from "@/components/kanban/TaskDetailModal";
import { EditTaskModal } from "@/components/tasks/EditTaskModal";
import { DeleteTaskModal } from "@/components/tasks/DeleteTaskModal";
import { useToast } from "@/components/providers/ToastProvider";

interface OverviewProps {
  tasks: Task[];
  schedules: Schedule[];
  courses?: Course[];
  roles?: string[];
  userId?: string;
  user?: User | null;
  onTaskMutate?: () => void;
  taskBoardSlot?: React.ReactNode;
}

export function Overview({
  tasks,
  schedules,
  courses = [],
  roles = [],
  userId,
  user,
  onTaskMutate,
  taskBoardSlot,
}: OverviewProps) {
  const { showToast } = useToast();
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [editTask, setEditTask] = useState<Task | null>(null);
  const [deleteTask, setDeleteTask] = useState<Task | null>(null);
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null);

  async function handleQuickComplete(task: Task, e: React.MouseEvent) {
    e.stopPropagation();
    if (completingTaskId) return;
    const prevStatus = task.status;

    try {
      setCompletingTaskId(task.id);
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "DONE" }),
      });
      if (!res.ok) {
        throw new Error("Status gagal diperbarui");
      }
      onTaskMutate?.();
      showToast({
        variant: "success",
        title: "Tugas ditandai selesai",
        description: task.title,
        action: {
          label: "Batalkan",
          onClick: async () => {
            const undoRes = await fetch(`/api/tasks/${task.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: prevStatus }),
            });
            if (undoRes.ok) {
              onTaskMutate?.();
            } else {
              showToast({ variant: "error", title: "Gagal membatalkan perubahan" });
            }
          },
        },
      });
    } catch (err) {
      console.error("Gagal menyelesaikan tugas:", err);
      showToast({ variant: "error", title: "Gagal menyelesaikan tugas", description: "Silakan coba lagi." });
    } finally {
      setCompletingTaskId(null);
    }
  }

  const now = new Date();

  const done = tasks.filter((task) => task.status === "DONE").length;
  const inProgress = tasks.filter((task) => task.status === "WAITING" || task.status === "IN_PROGRESS" || task.status === "NEED_REVIEW").length;
  const overdue = tasks.filter((task) => task.status !== "DONE" && task.dueDate && new Date(task.dueDate) < now).length;
  const personal = tasks.filter((task) => task.scope === "PERSONAL").length;
  const groupTasks = tasks.filter((task) => task.scope === "GROUP").length;
  const classTasks = tasks.filter((task) => task.scope === "CLASS").length;

  const completionRate = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;

  const activeTasksCount = tasks.filter((task) => task.status !== "DONE").length;

  // Beban tugas per mata kuliah
  const courseWorkloadMap = new Map<string, { id: string; code: string; name: string; count: number }>();
  tasks
    .filter((t) => t.status !== "DONE" && t.course)
    .forEach((t) => {
      const course = t.course!;
      const curr = courseWorkloadMap.get(course.id) || { id: course.id, code: course.code, name: course.name, count: 0 };
      curr.count += 1;
      courseWorkloadMap.set(course.id, curr);
    });

  const topCourseWorkloads = Array.from(courseWorkloadMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const overdueList = [...tasks]
    .filter((task) => task.status !== "DONE" && task.dueDate && new Date(task.dueDate) < now)
    .sort((a, b) => new Date(b.dueDate!).getTime() - new Date(a.dueDate!).getTime());

  const upcomingList = [...tasks]
    .filter((task) => task.status !== "DONE" && task.dueDate && new Date(task.dueDate) >= now)
    .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime());

  const urgentDeadlines = [...overdueList, ...upcomingList].slice(0, 6);

  const closestTask = upcomingList[0] ?? overdueList[0];
  const closestHours = closestTask ? Math.round((new Date(closestTask.dueDate!).getTime() - now.getTime()) / (1000 * 60 * 60)) : null;

  const stats = [
    {
      label: "Total Tugas",
      value: tasks.length,
      href: "/dashboard/tasks",
      icon: ListTodo,
      tone: "bg-blue-50 text-blue-600 dark:bg-[#2563EB]/15 dark:text-blue-400",
    },
    {
      label: "Selesai",
      value: done,
      href: "/dashboard/tasks?status=DONE",
      icon: CheckCircle2,
      tone: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400",
    },
    {
      label: "Berjalan",
      value: inProgress,
      href: "/dashboard/tasks?status=IN_PROGRESS",
      icon: Clock3,
      tone: "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400",
    },
    {
      label: "Terlambat",
      value: overdue,
      href: "/dashboard/tasks?status=ACTIVE",
      icon: AlertCircle,
      tone: "bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400",
    },
  ];

  return (
    <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-5">
      {/* 1. 4 Quick Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <Link
              key={stat.label}
              href={stat.href}
              className="group min-w-0 rounded-2xl border border-liquid-border bg-white p-3.5 shadow-glass transition hover:-translate-y-0.5 hover:border-blue-300 dark:border-white/[0.08] dark:bg-[#111318] dark:hover:border-[#2563EB]/40 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-liquid-text-secondary dark:text-slate-400">
                    {stat.label}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-liquid-text dark:text-slate-100 sm:text-3xl">
                    {stat.value}
                  </p>
                </div>

                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105 sm:h-11 sm:w-11 ${stat.tone}`}>
                  <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* 2. Productivity Progress & Countdown Bar */}
      <section className="w-full max-w-full min-w-0 rounded-2xl border border-liquid-border bg-white p-4 shadow-glass dark:border-white/[0.08] dark:bg-[#111318] sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-liquid-text dark:text-slate-100">Tingkat Penyelesaian Tugas</h3>
                <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                  {completionRate}% Selesai
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-liquid-text-secondary dark:text-slate-400">
                {done} dari {tasks.length} tugas telah diselesaikan
              </p>
            </div>
          </div>

          {closestTask && closestHours !== null && (
            <div
              className={`flex w-full max-w-full min-w-0 items-center gap-2 overflow-hidden rounded-xl border px-3.5 py-2 text-xs sm:w-auto sm:max-w-md ${
                closestHours < 0
                  ? "border-rose-200/70 bg-rose-50/90 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
                  : "border-amber-200/60 bg-amber-50/80 text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/40 dark:text-amber-300"
              }`}
            >
              <Flame
                className={`h-4 w-4 shrink-0 animate-pulse ${
                  closestHours < 0 ? "text-rose-600 dark:text-rose-400" : "text-amber-600 dark:text-amber-400"
                }`}
              />
              <div className="min-w-0 truncate">
                <span>{closestHours < 0 ? "Terlewat: " : "Deadline Terdekat: "}</span>
                <strong
                  className="inline-block max-w-[130px] truncate align-bottom font-bold text-slate-800 dark:text-slate-100 sm:max-w-[200px]"
                  title={closestTask.title}
                >
                  {closestTask.title}
                </strong>{" "}
                <span className="shrink-0 whitespace-nowrap">
                  (
                  {closestHours < 0
                    ? Math.abs(closestHours) >= 24
                      ? `${Math.floor(Math.abs(closestHours) / 24)} hari lalu`
                      : `${Math.max(1, Math.abs(closestHours))} jam lalu`
                    : closestHours >= 24
                      ? `${Math.floor(closestHours / 24)} hari lagi`
                      : closestHours > 0
                        ? `${closestHours} jam lagi`
                        : "Segera berakhir!"}
                  )
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Visual Progress Bar */}
        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.08]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-liquid-accent to-emerald-500 transition-all duration-500"
            style={{ width: `${completionRate}%` }}
          />
        </div>
      </section>

      {/* 3. Jadwal UTS / UAS (Collapsible, defaults collapsed) */}
      <OverviewExam />

      {/* 4. Deadline & Pengingat Tugas + Jadwal Hari Ini (with Exam events integrated) */}
      <div className="grid w-full max-w-full min-w-0 gap-4 sm:gap-5 lg:grid-cols-3">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-liquid-border bg-white p-4 shadow-glass dark:border-white/[0.08] dark:bg-[#111318] sm:p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-bold text-liquid-text dark:text-slate-100">Deadline &amp; Pengingat Tugas</h2>
              <p className="mt-1 text-xs text-liquid-text-secondary dark:text-slate-400">
                Tugas yang perlu segera diselesaikan, termasuk yang melewati tenggat.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {overdueList.length > 0 && (
                <span className="whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                  {overdueList.length} terlewat
                </span>
              )}
              <span className="whitespace-nowrap rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold text-liquid-accent dark:bg-[#2563EB]/15 dark:text-blue-300">
                {urgentDeadlines.length} tugas
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-2.5 sm:space-y-3">
            {urgentDeadlines.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-5 text-sm text-liquid-text-secondary dark:bg-white/[0.08]/50 dark:text-slate-400">
                🎉 Belum ada deadline yang mendekat. Waktunya santai!
              </div>
            ) : (
              urgentDeadlines.map((task) => {
                const isOverdue = Boolean(task.dueDate && new Date(task.dueDate) < now);
                const scopeBadge =
                  task.scope === "CLASS"
                    ? { label: "Kelas", cls: "bg-blue-50 text-blue-700 dark:bg-[#2563EB]/15 dark:text-blue-300" }
                    : task.scope === "GROUP"
                      ? { label: "Kelompok", cls: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300" }
                      : { label: "Personal", cls: "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300" };

                return (
                  <div
                    key={task.id}
                    onClick={() => setSelectedTask(task)}
                    className={`group flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 transition sm:p-4 ${
                      isOverdue
                        ? "border-rose-200/80 bg-rose-50/40 hover:border-rose-300 hover:bg-rose-50/70 dark:border-rose-900/50 dark:bg-rose-950/20 dark:hover:bg-rose-950/35"
                        : "border-slate-100 hover:border-liquid-accent/40 hover:bg-slate-50/80 dark:border-white/[0.08] dark:hover:border-blue-500/40 dark:hover:bg-[#1B1F27]/60"
                    }`}
                  >
                    {/* Quick Complete Checkbox */}
                    <button
                      type="button"
                      onClick={(e) => handleQuickComplete(task, e)}
                      disabled={completingTaskId === task.id}
                      title="Tandai Selesai"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-300 transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-600 dark:border-white/10 dark:bg-white/[0.08] dark:text-slate-600 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-400"
                    >
                      {completingTaskId === task.id ? (
                        <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                      ) : (
                        <Check className="h-4 w-4 opacity-0 transition group-hover:opacity-100" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-liquid-text transition-colors group-hover:text-liquid-accent dark:text-slate-100 dark:group-hover:text-blue-400">
                          {task.title}
                        </p>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${scopeBadge.cls}`}
                        >
                          {scopeBadge.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-liquid-text-secondary dark:text-slate-400">
                        {task.course
                          ? `${formatCourseCode(task.course.code, task.course.name)} · ${task.course.name}`
                          : "Tanpa mata kuliah"}
                      </p>
                    </div>

                    <div className="ml-2 shrink-0 text-right">
                      <p
                        className={`text-xs font-semibold ${
                          isOverdue ? "text-rose-600 dark:text-rose-400" : "text-liquid-text dark:text-slate-100"
                        }`}
                      >
                        {isOverdue ? "Terlewat · " : ""}
                        {formatWib(task.dueDate!, {
                          day: "2-digit",
                          month: "short",
                        })}
                      </p>
                      <p
                        className={`text-[11px] ${
                          isOverdue ? "text-rose-500 dark:text-rose-400/90" : "text-liquid-text-secondary dark:text-slate-400"
                        }`}
                      >
                        {formatWib(task.dueDate!, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        WIB
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <OverviewSchedule schedules={schedules} />
      </div>

      {/* 5. Papan Tugas (slot passed from DashboardShell) */}
      {taskBoardSlot}

      {/* 6. Kelompok Kuliah Saya */}
      <OverviewClassGroups />

      {/* Task Detail Modal for Overview */}
      {selectedTask && (
        <TaskDetailModal
          task={selectedTask}
          courses={courses}
          roles={roles}
          user={user}
          userId={userId}
          onClose={() => setSelectedTask(null)}
          onSubtasksMutated={onTaskMutate}
          onEdit={(t) => {
            setSelectedTask(null);
            setEditTask(t);
          }}
          onStatusChange={async (t, newStatus) => {
            const prevStatus = t.status;
            try {
              const res = await fetch(`/api/tasks/${t.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: newStatus }),
              });
              if (!res.ok) throw new Error("Gagal mengubah status tugas");
              onTaskMutate?.();
              setSelectedTask((prev) => (prev ? { ...prev, status: newStatus } : null));
              if (newStatus === "DONE") {
                showToast({
                  variant: "success",
                  title: "Tugas ditandai selesai",
                  description: t.title,
                  action: {
                    label: "Batalkan",
                    onClick: async () => {
                      const undoRes = await fetch(`/api/tasks/${t.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ status: prevStatus }),
                      });
                      if (undoRes.ok) onTaskMutate?.();
                    },
                  },
                });
              }
            } catch (err) {
              console.error("Gagal mengubah status tugas:", err);
              showToast({ variant: "error", title: "Gagal mengubah status tugas" });
            }
          }}
          onDelete={(t) => {
            setSelectedTask(null);
            setDeleteTask(t);
          }}
        />
      )}

      {editTask && (
        <EditTaskModal
          open={Boolean(editTask)}
          task={editTask}
          courses={courses}
          roles={roles}
          onClose={() => setEditTask(null)}
          onUpdated={() => {
            setEditTask(null);
            onTaskMutate?.();
            showToast({ variant: "success", title: "Tugas berhasil diperbarui" });
          }}
        />
      )}

      {deleteTask && (
        <DeleteTaskModal
          open={Boolean(deleteTask)}
          task={deleteTask}
          onClose={() => setDeleteTask(null)}
          onConfirm={async (t) => {
            const res = await fetch(`/api/tasks/${t.id}`, { method: "DELETE" });
            if (!res.ok) {
              const errData = await res.json().catch(() => null);
              throw new Error(errData?.error ?? "Gagal menghapus tugas");
            }
            setDeleteTask(null);
            onTaskMutate?.();
            showToast({ variant: "success", title: "Tugas berhasil dihapus" });
          }}
        />
      )}

      {/* 7. Course Workload & Task Composition */}
      <div className="grid w-full max-w-full min-w-0 gap-4 sm:gap-5 md:grid-cols-2">
        {/* Distribusi Beban per Matkul */}
        <section className="min-w-0 rounded-2xl border border-liquid-border bg-white p-4 shadow-glass dark:border-white/[0.08] dark:bg-[#111318] sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-white/[0.08]">
            <div className="flex min-w-0 items-center gap-2">
              <BarChart3 className="h-4 w-4 shrink-0 text-liquid-accent" />
              <h2 className="truncate text-sm font-bold text-liquid-text dark:text-slate-100">Beban Tugas per Mata Kuliah</h2>
            </div>
            <span className="shrink-0 text-xs text-slate-400 dark:text-slate-500">Tugas Aktif</span>
          </div>

          <div className="mt-4 space-y-3">
            {topCourseWorkloads.length === 0 ? (
              <p className="py-2 text-xs text-slate-400 dark:text-slate-500">Semua tugas mata kuliah sudah selesai.</p>
            ) : (
              topCourseWorkloads.map((cw) => {
                const percentage = Math.min(100, Math.round((cw.count / Math.max(1, activeTasksCount)) * 100));
                const shortCode = formatCourseCode(cw.code, cw.name);
                return (
                  <Link
                    key={cw.id}
                    href={`/dashboard/tasks?courseId=${encodeURIComponent(cw.id)}`}
                    className="group block space-y-1 rounded-lg px-1.5 py-1 -mx-1.5 transition hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 flex-1 truncate font-medium text-liquid-text group-hover:text-liquid-accent dark:text-slate-200 dark:group-hover:text-blue-400">
                        [{shortCode}] {cw.name}
                      </span>
                      <span className="shrink-0 font-semibold text-liquid-accent dark:text-blue-400">{cw.count} tugas</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.08]">
                      <div className="h-full rounded-full bg-liquid-accent" style={{ width: `${percentage}%` }} />
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </section>

        {/* Komposisi Tugas (Personal vs Kelas) */}
        <section className="min-w-0 rounded-2xl border border-liquid-border bg-white p-4 shadow-glass dark:border-white/[0.08] dark:bg-[#111318] sm:p-5">
          <h2 className="border-b border-slate-100 pb-3 text-sm font-bold text-liquid-text dark:border-white/[0.08] dark:text-slate-100">Komposisi &amp; Cakupan Tugas</h2>

          <div className="mt-4 space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-liquid-text-secondary dark:text-slate-400 font-medium">Tugas Kelas</span>
                <span className="font-bold text-blue-600 dark:text-blue-400">{classTasks} Tugas</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                <div className="h-full rounded-full bg-blue-500" style={{ width: `${tasks.length > 0 ? (classTasks / tasks.length) * 100 : 0}%` }} />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-liquid-text-secondary dark:text-slate-400 font-medium">Tugas Kelompok (Linked)</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">{groupTasks} Tugas</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                <div className="h-full rounded-full bg-indigo-500" style={{ width: `${tasks.length > 0 ? (groupTasks / tasks.length) * 100 : 0}%` }} />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-liquid-text-secondary dark:text-slate-400 font-medium">Tugas Personal (Privat)</span>
                <span className="font-bold text-violet-600 dark:text-violet-400">{personal} Tugas</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                <div className="h-full rounded-full bg-violet-500" style={{ width: `${tasks.length > 0 ? (personal / tasks.length) * 100 : 0}%` }} />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
