"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DragDropContext, type DropResult } from "@hello-pangea/dnd";
import { LayoutGrid, List, CalendarDays, Sparkles, PanelRightClose, PanelRightOpen } from "lucide-react";
import type { Task, TaskStatus } from "@/types";
import dynamic from "next/dynamic";
import { useCourses } from "@/hooks/useCourses";
import { useRole } from "@/hooks/useRole";
import { canManageTargetScope } from "@/lib/task-access";
import { KANBAN_COLUMNS, KANBAN_META } from "./types";
import { KanbanColumn } from "./KanbanColumn";
import { TaskListView } from "./TaskListView";

const TaskCalendarView = dynamic(
  () => import("./TaskCalendarView").then((m) => m.TaskCalendarView),
  { ssr: false }
);
const EditTaskModal = dynamic(
  () => import("@/components/tasks/EditTaskModal").then((m) => m.EditTaskModal),
  { ssr: false }
);
const DeleteTaskModal = dynamic(
  () => import("@/components/tasks/DeleteTaskModal").then((m) => m.DeleteTaskModal),
  { ssr: false }
);
const TaskDetailModal = dynamic(
  () => import("./TaskDetailModal").then((m) => m.TaskDetailModal),
  { ssr: false }
);

interface Props {
  tasks: Task[];
  isLoading?: boolean;
  onMutated?: () => void;
}

export function KanbanBoard({ tasks, isLoading = false, onMutated }: Props) {
  const { courses } = useCourses();
  const { roles, user } = useRole();

  const [viewMode, setViewMode] = useState<"kanban" | "list" | "calendar">("kanban");
  const [items, setItems] = useState<Task[]>(tasks);
  const [isDragging, setIsDragging] = useState(false);
  const [justMovedTaskId, setJustMovedTaskId] = useState<string | null>(null);
  const [activeMobileTab, setActiveMobileTab] = useState<TaskStatus>("TODO");
  const [isDesktop, setIsDesktop] = useState(false);
  const [isDoneCollapsed, setIsDoneCollapsed] = useState(false);
  const [celebrationTaskTitle, setCelebrationTaskTitle] = useState<string | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const paramTaskId = searchParams.get("taskId");
  const lastOpenedParamIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!paramTaskId) {
      lastOpenedParamIdRef.current = null;
      return;
    }
    if (lastOpenedParamIdRef.current === paramTaskId) return;
    if (tasks.length > 0) {
      const target = tasks.find((t) => t.id === paramTaskId);
      if (target) {
        lastOpenedParamIdRef.current = paramTaskId;
        setDetailTask(target);
      }
    }
  }, [paramTaskId, tasks]);

  function handleCloseDetailModal() {
    setDetailTask(null);
    if (paramTaskId) {
      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.delete("taskId");
      const query = nextParams.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem("fatisda_task_view");
      if (saved === "list" || saved === "kanban" || saved === "calendar") {
        setViewMode(saved);
      }
      const savedDoneCollapse = localStorage.getItem("fatisda_kanban_done_collapsed");
      if (savedDoneCollapse === "true") {
        setIsDoneCollapsed(true);
      }
    } catch {}

    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      const mq = window.matchMedia("(min-width: 768px)");
      setIsDesktop(mq.matches);
      const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
  }, []);

  const toggleDoneCollapsed = () => {
    setIsDoneCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("fatisda_kanban_done_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  function triggerDoneCelebration(title: string) {
    setCelebrationTaskTitle(title);
    setTimeout(() => {
      setCelebrationTaskTitle((curr) => (curr === title ? null : curr));
    }, 1800);
  }

  const handleToggleView = (mode: "kanban" | "list" | "calendar") => {
    setViewMode(mode);
    try {
      localStorage.setItem("fatisda_task_view", mode);
    } catch {}
  };

  useEffect(() => {
    setItems(tasks);
    setDetailTask((prev) => (prev ? tasks.find((t) => t.id === prev.id) ?? prev : null));
  }, [tasks]);

  function handleDragStart() {
    setIsDragging(true);
  }

  async function handleMoveTask(task: Task, newStatus: TaskStatus) {
    if (task.status === newStatus) return;

    if (newStatus === "DONE") {
      triggerDoneCelebration(task.title);
    }
    setJustMovedTaskId(task.id);
    setTimeout(() => {
      setJustMovedTaskId((curr) => (curr === task.id ? null : curr));
    }, 1500);

    const previous = items;
    setItems((current) => current.map((t) => (t.id === task.id ? { ...t, status: newStatus } : t)));

    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status: newStatus,
        }),
      });

      if (!response.ok) {
        throw new Error("Gagal memperbarui status tugas.");
      }

      const data = await response.json();
      if (data.task) {
        setItems((current) => current.map((t) => (t.id === task.id ? data.task : t)));
      }

      onMutated?.();
    } catch (error) {
      console.error("[Kanban] update status error", error);
      setItems(previous);
    }
  }

  const canManageClassTasks = roles.some((role) => ["ADMIN", "OWNER", "KETUA_ANGKATAN", "PJ_KELAS", "PJ_MATKUL"].includes(String(role)));

  function canModifyTask(task: Task): boolean {
    if (!user) return false;
    if (task.createdById === user.id) return true;
    if (task.scope === "GROUP" && Boolean(task.members?.some((m) => m.userId === user.id))) return true;
    if (task.scope === "CLASS") return canManageTargetScope(user, task.prodi, task.kelas);
    return false;
  }

  function canDeleteTask(task: Task): boolean {
    if (!user) return false;
    if (task.createdById === user.id) return true;
    if (task.scope === "CLASS") return canManageTargetScope(user, task.prodi, task.kelas);
    return false;
  }

  async function handleBulkStatusChange(selectedTasks: Task[], newStatus: TaskStatus) {
    const targets = selectedTasks.filter((t) => t.status !== newStatus);
    if (targets.length === 0) return;

    const targetIds = new Set(targets.map((t) => t.id));
    const previous = items;
    setItems((current) => current.map((t) => (targetIds.has(t.id) ? { ...t, status: newStatus } : t)));
    if (newStatus === "DONE") {
      triggerDoneCelebration(`${targets.length} tugas`);
    }

    try {
      const results = await Promise.all(
        targets.map((t) =>
          fetch(`/api/tasks/${t.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: newStatus }),
          })
        )
      );
      if (results.some((res) => !res.ok)) {
        setItems(previous);
      }
      onMutated?.();
    } catch (error) {
      console.error("[Kanban] bulk status update error", error);
      setItems(previous);
    }
  }

  async function handleBulkDelete(selectedTasks: Task[]) {
    const deletable = selectedTasks.filter((t) => canDeleteTask(t));
    if (deletable.length === 0) return;

    const deleteIds = new Set(deletable.map((t) => t.id));
    const previous = items;
    setItems((current) => current.filter((t) => !deleteIds.has(t.id)));

    try {
      const results = await Promise.all(
        deletable.map((t) =>
          fetch(`/api/tasks/${t.id}`, {
            method: "DELETE",
          })
        )
      );
      if (results.some((res) => !res.ok)) {
        setItems(previous);
      }
      onMutated?.();
    } catch (error) {
      console.error("[Kanban] bulk delete error", error);
      setItems(previous);
    }
  }

  async function handleConfirmDelete(task: Task) {
    const previous = items;
    setItems((curr) => curr.filter((t) => t.id !== task.id));

    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "Gagal menghapus tugas.");
      }

      onMutated?.();
    } catch (err) {
      console.error("[Kanban] delete error", err);
      setItems(previous);
      throw err;
    }
  }

  async function handleDragEnd(result: DropResult) {
    setIsDragging(false);

    if (!result.destination) return;

    const taskId = result.draggableId;
    const destinationStatus = result.destination.droppableId as TaskStatus;
    const sourceStatus = result.source.droppableId as TaskStatus;

    if (!KANBAN_COLUMNS.includes(destinationStatus)) {
      return;
    }

    if (destinationStatus !== sourceStatus) {
      if (destinationStatus === "DONE") {
        const movedTask = items.find((t) => t.id === taskId);
        if (movedTask) triggerDoneCelebration(movedTask.title);
      }
      setJustMovedTaskId(taskId);
      setTimeout(() => {
        setJustMovedTaskId((curr) => (curr === taskId ? null : curr));
      }, 1500);
    }

    const previous = items;

    setItems((current) => current.map((task) => (task.id === taskId ? { ...task, status: destinationStatus } : task)));

    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status: destinationStatus,
        }),
      });

      if (!response.ok) {
        throw new Error("Gagal memperbarui status tugas.");
      }

      const data = await response.json();

      if (data.task) {
        setItems((current) => current.map((task) => (task.id === taskId ? data.task : task)));
      }

      onMutated?.();
    } catch (error) {
      console.error("[Kanban] update status", error);
      setItems(previous);
    }
  }



  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-64 animate-pulse rounded-2xl border border-slate-100 dark:border-white/[0.08] bg-white dark:bg-[#111318] p-4 shadow-sm" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* View Mode Toggle: Kanban vs List vs Calendar (fits cleanly on 360px mobile) */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="grid w-full grid-cols-3 gap-1 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-100/80 dark:bg-[#161920]/80 p-1 shadow-sm sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => handleToggleView("kanban")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition cursor-pointer sm:px-2.5 sm:py-1 ${
              viewMode === "kanban"
                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Kanban</span>
            <span className="hidden sm:inline">Papan Kanban</span>
          </button>
          <button
            type="button"
            onClick={() => handleToggleView("list")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition cursor-pointer sm:px-2.5 sm:py-1 ${
              viewMode === "list"
                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <List className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Daftar</span>
            <span className="hidden sm:inline">Daftar / Tabel</span>
          </button>
          <button
            type="button"
            onClick={() => handleToggleView("calendar")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition cursor-pointer sm:px-2.5 sm:py-1 ${
              viewMode === "calendar"
                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5 shrink-0" />
            <span>Kalender</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {viewMode === "kanban" && (
            <button
              type="button"
              onClick={toggleDoneCollapsed}
              className="hidden xl:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111318] px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1B1F27] transition shadow-sm"
            >
              {isDoneCollapsed ? <PanelRightOpen className="h-3.5 w-3.5 text-emerald-500" /> : <PanelRightClose className="h-3.5 w-3.5 text-slate-400" />}
              <span>{isDoneCollapsed ? "Buka Kolom Selesai" : "Lipat Kolom Selesai"}</span>
            </button>
          )}
          <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500 hidden sm:block">
            Tampilan: {viewMode === "kanban" ? "Papan 5 Kolom" : viewMode === "list" ? "Daftar Terurut" : "Kalender Deadline"}
          </div>
        </div>
      </div>

      {/* Zero-RAM Celebration Pop Banner when a task moves to DONE */}
      {celebrationTaskTitle && (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-300/80 dark:border-emerald-700/80 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 dark:from-emerald-950/70 dark:via-teal-950/60 dark:to-emerald-950/70 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-200 shadow-md animate-in fade-in zoom-in-95 duration-200">
          <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="truncate">Mantap! Tugas &ldquo;{celebrationTaskTitle}&rdquo; selesai dikerjakan! 🎉</span>
        </div>
      )}

      {viewMode === "list" ? (
        <TaskListView
          tasks={items}
          onSelect={(task) => setDetailTask(task)}
          onMoveStatus={handleMoveTask}
          onEdit={(task) => (canModifyTask(task) ? setEditingTask(task) : undefined)}
          onDelete={(task) => (canDeleteTask(task) ? setDeletingTask(task) : undefined)}
          canModifyTask={canModifyTask}
          canDeleteTask={canDeleteTask}
          onBulkStatusChange={handleBulkStatusChange}
          onBulkDelete={handleBulkDelete}
          justMovedTaskId={justMovedTaskId}
        />
      ) : viewMode === "calendar" ? (
        <TaskCalendarView
          tasks={items}
          onSelect={(task) => setDetailTask(task)}
          onMoveStatus={handleMoveTask}
        />
      ) : (
        <>
          {/* Mobile Status Switcher Tabs (Segmented 5-Column Bar on < md) */}
          <div className="grid grid-cols-5 gap-1 p-1 rounded-2xl bg-slate-100/90 dark:bg-[#161920]/90 border border-slate-200/80 dark:border-white/10 md:hidden shadow-sm">
            {KANBAN_COLUMNS.map((status) => {
              const meta = KANBAN_META[status];
              const count = items.filter((task) => task.status === status).length;
              const isActive = activeMobileTab === status;

              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setActiveMobileTab(status)}
                  className={`flex flex-col items-center justify-center py-2 px-0.5 rounded-xl transition-all cursor-pointer min-w-0 ${
                    isActive
                      ? "bg-white dark:bg-[#111318] text-liquid-accent dark:text-blue-400 shadow-sm font-bold"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium"
                  }`}
                >
                  <span className="text-[10px] sm:text-[11px] leading-tight truncate max-w-full px-0.5">{meta.shortLabel}</span>
                  <span
                    className={`mt-1 inline-flex items-center justify-center min-w-[18px] h-4 px-1 rounded-full text-[9px] sm:text-[10px] font-bold ${
                      isActive
                        ? "bg-liquid-accent/15 text-liquid-accent dark:bg-[#2563EB]/20 dark:text-blue-300"
                        : "bg-slate-200/70 dark:bg-slate-700/70 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Mobile Active Column View (Fluid 100% width, zero horizontal snap lag) */}
          <div className="md:hidden">
            <KanbanColumn
              status={activeMobileTab}
              tasks={items.filter((task) => task.status === activeMobileTab)}
              isDraggingAny={false}
              justMovedTaskId={justMovedTaskId}
              isMobileSingleView={true}
              onSelect={(task) => setDetailTask(task)}
              onMoveStatus={handleMoveTask}
              canModifyTask={canModifyTask}
              canDeleteTask={canDeleteTask}
              onEdit={(task) => setEditingTask(task)}
              onDelete={(task) => setDeletingTask(task)}
            />
          </div>

          {/* Desktop Multi-Column Kanban Board (>= md) */}
          {isDesktop && (
            <div className="hidden md:block">
              <DragDropContext onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:flex xl:items-stretch gap-3.5">
                  {KANBAN_COLUMNS.map((status) => {
                    const isDone = status === "DONE";
                    const collapsed = isDone && isDoneCollapsed;
                    return (
                      <div
                        key={status}
                        className={
                          collapsed
                            ? "min-w-0 xl:w-16 xl:shrink-0 transition-all duration-200"
                            : "min-w-0 xl:flex-1 transition-all duration-200"
                        }
                      >
                        <KanbanColumn
                          status={status}
                          tasks={items.filter((task) => task.status === status)}
                          isDraggingAny={isDragging}
                          justMovedTaskId={justMovedTaskId}
                          isCollapsed={collapsed}
                          onToggleCollapse={isDone ? toggleDoneCollapsed : undefined}
                          onSelect={(task) => setDetailTask(task)}
                          onMoveStatus={handleMoveTask}
                          canModifyTask={canModifyTask}
                          canDeleteTask={canDeleteTask}
                          onEdit={(task) => setEditingTask(task)}
                          onDelete={(task) => setDeletingTask(task)}
                        />
                      </div>
                    );
                  })}
                </div>
              </DragDropContext>
            </div>
          )}
        </>
      )}

      {detailTask && (
        <TaskDetailModal
          task={detailTask}
          courses={courses}
          roles={roles}
          userId={user?.id}
          user={user}
          onClose={handleCloseDetailModal}
          onEdit={(task) => {
            setDetailTask(null);
            setEditingTask(task);
          }}
          onDelete={(task) => {
            setDetailTask(null);
            setDeletingTask(task);
          }}
          onStatusChange={async (task, newStatus) => {
            await handleMoveTask(task, newStatus);
            setDetailTask((prev) => (prev ? { ...prev, status: newStatus } : null));
          }}
          onSubtasksMutated={() => onMutated?.()}
        />
      )}

      {editingTask && (
        <EditTaskModal
          open={!!editingTask}
          task={editingTask}
          courses={courses}
          roles={roles}
          onClose={() => setEditingTask(null)}
          onUpdated={() => {
            setEditingTask(null);
            onMutated?.();
          }}
        />
      )}

      {deletingTask && <DeleteTaskModal open={!!deletingTask} task={deletingTask} onClose={() => setDeletingTask(null)} onConfirm={handleConfirmDelete} />}
    </div>
  );
}
