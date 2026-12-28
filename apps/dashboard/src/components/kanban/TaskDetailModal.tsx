import { useEffect, useState } from "react";
import { 
  X, 
  CalendarClock, 
  Check,
  CheckCircle2, 
  CheckSquare,
  Clock3, 
  User, 
  BookOpen, 
  Link2,
  ListChecks,
  Pencil, 
  Plus,
  Sparkles,
  Trash2, 
  MessageSquare, 
  History, 
  AlertCircle,
  ArrowRight,
  Loader2
} from "lucide-react";
import type { Task, TaskStatus, TaskSubtask, Course, Role } from "@/types";
import { formatCourseCode } from "@/lib/course-code";
import { formatDueDate, getUrgency } from "@/lib/due-date";
import { canManageTargetScope, canManageTaskSubtasks, type TaskViewerContext } from "@/lib/task-access";
import { formatWib } from "@/lib/datetime";
import { TaskCommentSection } from "./TaskCommentSection";
import { useToast } from "@/components/providers/ToastProvider";
import useSWR from "swr";

function renderLinkifiedText(text: string): React.ReactNode {
  const urlRe = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/gi;
  const parts = text.split(urlRe);
  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-medium text-[#1D4ED8] underline underline-offset-2 hover:opacity-80 dark:text-blue-400"
        >
          {part}
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

interface TaskDetailModalProps {
  task: Task | null;
  courses: Course[];
  roles: Role[] | string[];
  userId?: string;
  user?: TaskViewerContext | null;
  onClose: () => void;
  onEdit?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  onStatusChange?: (task: Task, newStatus: TaskStatus) => Promise<void> | void;
  onSubtasksMutated?: () => void;
}

interface ActivityItem {
  id: string;
  action: string;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  user: {
    name?: string | null;
    username: string;
    avatar: string | null;
  };
}

const fetcher = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) {
    throw new Error("Gagal memuat riwayat aktivitas");
  }
  return r.json();
};

const statusOptions: { value: TaskStatus; label: string; bg: string; text: string; ring: string }[] = [
  { value: "TODO", label: "Todo", bg: "bg-slate-100 dark:bg-[#161920]", text: "text-slate-700 dark:text-slate-300", ring: "ring-slate-300 dark:ring-slate-600" },
  { value: "WAITING", label: "Waiting List", bg: "bg-purple-50 dark:bg-purple-950/50", text: "text-purple-700 dark:text-purple-300", ring: "ring-purple-400" },
  { value: "IN_PROGRESS", label: "In Progress", bg: "bg-blue-50 dark:bg-[#2563EB]/15", text: "text-[#1D4ED8] dark:text-blue-300", ring: "ring-sky-400" },
  { value: "NEED_REVIEW", label: "Need Review", bg: "bg-amber-50 dark:bg-amber-950/50", text: "text-amber-700 dark:text-amber-300", ring: "ring-amber-400" },
  { value: "DONE", label: "Done", bg: "bg-emerald-50 dark:bg-emerald-950/50", text: "text-emerald-700 dark:text-emerald-300", ring: "ring-emerald-400" },
];

export function TaskDetailModal({
  task,
  courses,
  roles,
  userId,
  user,
  onClose,
  onEdit,
  onDelete,
  onStatusChange,
  onSubtasksMutated,
}: TaskDetailModalProps) {
  const [activeTab, setActiveTab] = useState<"comments" | "activity">("comments");
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [subtasks, setSubtasks] = useState<TaskSubtask[]>(task?.subtasks ?? []);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [newSubtaskAssignee, setNewSubtaskAssignee] = useState("");
  const [subtaskLoading, setSubtaskLoading] = useState(false);

  useEffect(() => {
    setSubtasks(task?.subtasks ?? []);
    setNewSubtaskTitle("");
    setNewSubtaskAssignee("");
  }, [task?.id, task?.subtasks]);

  const { showToast } = useToast();

  async function handleCopyLink() {
    if (!task || typeof window === "undefined") return;
    const url = `${window.location.origin}/dashboard/tasks?taskId=${task.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      showToast({ variant: "success", title: "Tautan tugas disalin" });
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      showToast({ variant: "error", title: "Gagal menyalin tautan", description: "Salin URL secara manual dari address bar." });
    }
  }

  // Activity logs
  const { data: activityData, isLoading: activityLoading, mutate: mutateActivity } = useSWR<{ activities: ActivityItem[] }>(
    task ? `/api/tasks/${task.id}/activities` : null,
    fetcher
  );

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && task) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [task, onClose]);

  if (!task) return null;

  const urgency = getUrgency(task.dueDate, task.status);
  const viewerCtx: TaskViewerContext = user ?? { roles: roles.map(String) };
  const isOwner = task.createdById === userId;
  const isGroupMember = task.scope === "GROUP" && (isOwner || Boolean(task.members?.some((m) => m.userId === userId)));
  const canModify = isOwner || isGroupMember || (task.scope === "CLASS" && canManageTargetScope(viewerCtx, task.prodi, task.kelas));
  const canDelete = isOwner || (task.scope === "CLASS" && canManageTargetScope(viewerCtx, task.prodi, task.kelas));

  const canManageSubtasks = userId ? canManageTaskSubtasks(task, userId, viewerCtx) : false;
  const doneSubtasks = subtasks.filter((s) => s.isDone).length;
  const subtaskPct = subtasks.length > 0 ? Math.round((doneSubtasks / subtasks.length) * 100) : 0;

  async function handleAddSubtask(e: React.FormEvent) {
    e.preventDefault();
    if (!task || !newSubtaskTitle.trim() || subtaskLoading) return;
    setSubtaskLoading(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}/subtasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newSubtaskTitle.trim(),
          assigneeId: newSubtaskAssignee || null,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const added: TaskSubtask[] = Array.isArray(data.subtasks) ? data.subtasks : data.subtask ? [data.subtask] : [];
        setSubtasks((prev) => [...prev, ...added]);
        setNewSubtaskTitle("");
        setNewSubtaskAssignee("");
        onSubtasksMutated?.();
      }
    } finally {
      setSubtaskLoading(false);
    }
  }

  async function handleAutoSplitGroupSubtasks() {
    if (!task || !task.members || task.members.length === 0 || subtaskLoading) return;
    setSubtaskLoading(true);
    try {
      const items = task.members.map((m) => ({
        title: `Bagian ${m.user.name || m.user.username}`,
        assigneeId: m.userId,
      }));
      const res = await fetch(`/api/tasks/${task.id}/subtasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      if (res.ok) {
        const data = await res.json();
        const added: TaskSubtask[] = Array.isArray(data.subtasks) ? data.subtasks : [];
        setSubtasks((prev) => [...prev, ...added]);
        onSubtasksMutated?.();
      }
    } finally {
      setSubtaskLoading(false);
    }
  }

  async function handleToggleSubtask(sub: TaskSubtask) {
    if (!task || !canManageSubtasks) return;
    const nextDone = !sub.isDone;
    setSubtasks((prev) => prev.map((s) => (s.id === sub.id ? { ...s, isDone: nextDone } : s)));
    try {
      const res = await fetch(`/api/tasks/${task.id}/subtasks/${sub.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDone: nextDone }),
      });
      if (res.ok) {
        onSubtasksMutated?.();
      } else {
        setSubtasks((prev) => prev.map((s) => (s.id === sub.id ? sub : s)));
      }
    } catch {
      setSubtasks((prev) => prev.map((s) => (s.id === sub.id ? sub : s)));
    }
  }

  async function handleDeleteSubtask(subId: string) {
    if (!task || !canManageSubtasks) return;
    const prevList = subtasks;
    setSubtasks((prev) => prev.filter((s) => s.id !== subId));
    try {
      const res = await fetch(`/api/tasks/${task.id}/subtasks/${subId}`, { method: "DELETE" });
      if (res.ok) {
        onSubtasksMutated?.();
      } else {
        setSubtasks(prevList);
      }
    } catch {
      setSubtasks(prevList);
    }
  }

  async function handleQuickStatus(newStatus: TaskStatus) {
    if (!task || task.status === newStatus || statusUpdating) return;
    setStatusUpdating(true);
    try {
      if (onStatusChange) {
        await onStatusChange(task, newStatus);
      }
      mutateActivity();
    } finally {
      setStatusUpdating(false);
    }
  }

  function formatActionText(action: string, oldVal: string | null, newVal: string | null) {
    switch (action) {
      case "CREATED":
        return `Membuat tugas "${newVal || ""}"`;
      case "STATUS_CHANGED":
        return `Mengubah status: ${oldVal || "-"} → ${newVal || "-"}`;
      case "TITLE_CHANGED":
        return `Mengubah judul tugas`;
      default:
        return action;
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto overscroll-contain"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-3xl border border-liquid-border dark:border-white/[0.08] bg-white dark:bg-[#111318] shadow-2xl animate-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/[0.08] px-4 py-3 sm:px-6 sm:py-4 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                task.scope === "CLASS"
                  ? "bg-blue-50 text-blue-600 dark:bg-[#2563EB]/15 dark:text-blue-300 border border-blue-200 dark:border-[#2563EB]/25"
                  : task.scope === "GROUP"
                    ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900"
                    : "bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300 border border-violet-200 dark:border-violet-900"
              }`}
            >
              {task.scope === "CLASS" ? "Tugas Kelas" : task.scope === "GROUP" ? "Tugas Kelompok" : "Tugas Personal"}
            </span>

            {task.course && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-[#161920] px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                <BookOpen className="h-3 w-3" />
                {formatCourseCode(task.course.code, task.course.name)}
              </span>
            )}

            {task.kelas && (
              <span className="rounded-full bg-slate-100 dark:bg-[#161920] px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                Kelas {task.kelas}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-[#1B1F27] dark:hover:text-slate-200 transition"
              title="Salin tautan langsung ke tugas ini"
            >
              {linkCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden sm:inline text-emerald-600 dark:text-emerald-400">Tersalin</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Salin Link</span>
                </>
              )}
            </button>

            {canModify && onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(task);
                }}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1B1F27] hover:text-slate-600 dark:hover:text-slate-200 transition"
                title="Edit Tugas"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}

            {canDelete && onDelete && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDelete(task);
                }}
                className="rounded-xl p-2 text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400 transition"
                title="Hapus Tugas"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1B1F27] hover:text-slate-600 dark:hover:text-slate-200 transition"
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4 sm:space-y-6">
          {/* Title & Course */}
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
              {task.title}
            </h2>
            {task.course && (
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                {formatCourseCode(task.course.code, task.course.name)} · {task.course.name}
              </p>
            )}
          </div>

          {/* Quick Status Bar */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
              Status Pengerjaan
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {statusOptions.map((opt) => {
                const isCurrent = task.status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleQuickStatus(opt.value)}
                    disabled={statusUpdating}
                    className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-all ${
                      isCurrent
                        ? `${opt.bg} ${opt.text} ring-2 ${opt.ring} shadow-sm font-extrabold`
                        : "bg-slate-50 dark:bg-[#161920]/60 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1B1F27]"
                    }`}
                  >
                    {isCurrent && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Due Date & Deadline Banner */}
          {task.dueDate && (
            <div
              className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-2xl p-3.5 text-xs ${
                urgency === "overdue"
                  ? "bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300"
                  : urgency === "dueSoon"
                  ? "bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300"
                  : "bg-slate-50 dark:bg-[#161920]/60 border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300"
              }`}
            >
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 shrink-0" />
                <div>
                  <span className="font-bold">Batas Pengumpulan: </span>
                  <span>{formatWib(task.dueDate, { dateStyle: "full", timeStyle: "short" })} WIB</span>
                </div>
              </div>
              <span className="self-start sm:self-auto rounded-full bg-white/80 dark:bg-[#111318]/80 px-2 py-0.5 text-[10px] font-bold shadow-sm">
                {formatDueDate(task.dueDate)}
              </span>
            </div>
          )}

          {/* Description */}
          {task.description && (
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                Catatan / Petunjuk Tugas
              </label>
              <div className="rounded-2xl border border-slate-100 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#161920]/40 p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                {renderLinkifiedText(task.description)}
              </div>
            </div>
          )}

          {/* Group Members Section */}
          {task.scope === "GROUP" && task.members && task.members.length > 0 && (
            <div className="rounded-2xl border border-indigo-100 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  Anggota Kelompok ({task.members.length} orang)
                </span>
                <span className="rounded-full bg-indigo-100 dark:bg-indigo-900/60 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                  Linked Progress
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {task.members.map((m) => {
                  const displayName = m.user.name || m.user.username;
                  return (
                    <div
                      key={m.id}
                      className="inline-flex items-center gap-2 rounded-xl border border-indigo-200/70 dark:border-indigo-800/60 bg-white dark:bg-[#161920] px-2.5 py-1.5 text-xs shadow-sm"
                    >
                      {m.user.avatar ? (
                        <img src={m.user.avatar} alt={displayName} className="h-5 w-5 rounded-full object-cover" />
                      ) : (
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                          {displayName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{displayName}</span>
                        <span className="ml-1 font-mono text-[10px] text-slate-400">@{m.user.username}</span>
                      </div>
                      {m.role === "LEADER" && (
                        <span className="rounded bg-indigo-50 dark:bg-indigo-950/80 px-1.5 py-0.5 text-[9px] font-bold text-indigo-600 dark:text-indigo-300">
                          Ketua
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subtasks / Pembagian Kerja Checklist */}
          {(subtasks.length > 0 || canManageSubtasks) && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/50 dark:bg-[#161920]/30 p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListChecks className="h-4 w-4 text-liquid-accent dark:text-blue-400" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Checklist / Sub-tugas
                  </span>
                  {subtasks.length > 0 && (
                    <span className="rounded-full bg-liquid-accent/10 px-2 py-0.5 text-[10px] font-bold text-liquid-accent dark:bg-[#2563EB]/20 dark:text-blue-300">
                      {doneSubtasks}/{subtasks.length} ({subtaskPct}%)
                    </span>
                  )}
                </div>

                {task.scope === "GROUP" && task.members && task.members.length > 1 && subtasks.length === 0 && canManageSubtasks && (
                  <button
                    type="button"
                    onClick={handleAutoSplitGroupSubtasks}
                    disabled={subtaskLoading}
                    className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-300"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Bagi Rata per Anggota</span>
                  </button>
                )}
              </div>

              {subtasks.length > 0 && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#161920]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${subtaskPct === 100 ? "bg-emerald-500" : "bg-liquid-accent"}`}
                    style={{ width: `${subtaskPct}%` }}
                  />
                </div>
              )}

              {subtasks.length > 0 && (
                <ul className="space-y-1.5">
                  {subtasks.map((sub) => (
                    <li
                      key={sub.id}
                      className="group flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white px-2.5 py-2 text-xs transition dark:border-white/[0.08] dark:bg-[#111318]"
                    >
                      <button
                        type="button"
                        disabled={!canManageSubtasks}
                        onClick={() => void handleToggleSubtask(sub)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:cursor-default"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                            sub.isDone
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-slate-300 bg-white dark:border-slate-600 dark:bg-[#161920]"
                          }`}
                        >
                          {sub.isDone && <Check className="h-3 w-3" />}
                        </span>
                        <span className={`truncate font-medium ${sub.isDone ? "text-slate-400 line-through" : "text-slate-800 dark:text-slate-100"}`}>
                          {sub.title}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {sub.assignee && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                            title={sub.assignee.name || sub.assignee.username}
                          >
                            {sub.assignee.name || sub.assignee.username}
                          </span>
                        )}
                        {canManageSubtasks && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteSubtask(sub.id)}
                            className="rounded-lg p-1 text-slate-400 opacity-70 transition hover:bg-rose-50 hover:text-rose-600 hover:opacity-100 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                            title="Hapus sub-tugas"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {canManageSubtasks && (
                <form onSubmit={handleAddSubtask} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={newSubtaskTitle}
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                    placeholder="Tambah langkah atau bagian kerja..."
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none transition focus:border-liquid-accent dark:border-white/10 dark:bg-[#111318] dark:text-slate-100"
                  />
                  {task.scope === "GROUP" && task.members && task.members.length > 0 && (
                    <select
                      value={newSubtaskAssignee}
                      onChange={(e) => setNewSubtaskAssignee(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 outline-none dark:border-white/10 dark:bg-[#111318] dark:text-slate-200"
                    >
                      <option value="">Siapa saja</option>
                      {task.members.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.user.name || m.user.username}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="submit"
                    disabled={subtaskLoading || !newSubtaskTitle.trim()}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-liquid-accent px-3 py-2 text-xs font-bold text-white transition hover:brightness-95 disabled:opacity-50"
                  >
                    {subtaskLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                    <span>Tambah</span>
                  </button>
                </form>
              )}

              {task.scope === "CLASS" && !canManageSubtasks && subtasks.length > 0 && (
                <p className="text-[10px] text-slate-400">Checklist kelas ini dikelola oleh PJ Kelas / Pengurus.</p>
              )}
            </div>
          )}

          {/* Meta Info: Pembuat & Penerima */}
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-white/[0.08]">
            {task.createdBy && (
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Dibuat oleh:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{task.createdBy.name || task.createdBy.username}</span>
                {task.createdBy.name && task.createdBy.name !== task.createdBy.username && (
                  <span className="font-mono text-[10px] text-slate-400">@{task.createdBy.username}</span>
                )}
              </div>
            )}
            {task.assignee && (
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Penerima tugas:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">{task.assignee.name || task.assignee.username}</span>
              </div>
            )}
          </div>

          {/* Interactive Tabs: Diskusi & Riwayat */}
          <div className="pt-2">
            <div className="flex items-center gap-4 border-b border-slate-100 dark:border-white/[0.08] mb-4">
              <button
                type="button"
                onClick={() => setActiveTab("comments")}
                className={`flex items-center gap-1.5 pb-2.5 text-xs font-bold transition-colors border-b-2 -mb-px ${
                  activeTab === "comments"
                    ? "border-liquid-accent text-liquid-accent dark:border-sky-400 dark:text-blue-400"
                    : "border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Diskusi & Komentar</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("activity")}
                className={`flex items-center gap-1.5 pb-2.5 text-xs font-bold transition-colors border-b-2 -mb-px ${
                  activeTab === "activity"
                    ? "border-liquid-accent text-liquid-accent dark:border-sky-400 dark:text-blue-400"
                    : "border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span>Riwayat Aktivitas</span>
              </button>
            </div>

            {/* Tab 1: Comments */}
            {activeTab === "comments" && (
              <div>
                <TaskCommentSection taskId={task.id} />
              </div>
            )}

            {/* Tab 2: Activity Log Timeline */}
            {activeTab === "activity" && (
              <div className="space-y-3">
                {activityLoading ? (
                  <div className="flex justify-center py-6 text-slate-400">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                ) : !activityData?.activities || activityData.activities.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-3 text-center">Belum ada catatan aktivitas pada tugas ini.</p>
                ) : (
                  <div className="relative pl-6 space-y-3 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                    {activityData.activities.map((act) => (
                      <div key={act.id} className="relative flex flex-col text-xs">
                        <div className="absolute -left-6 top-1 h-2 w-2 rounded-full bg-liquid-accent dark:bg-sky-400 ring-4 ring-white dark:ring-[#111318]" />
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {act.user.name || act.user.username}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {formatWib(act.createdAt, {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {formatActionText(act.action, act.oldValue, act.newValue)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 dark:border-white/[0.08] px-4 py-3 sm:px-6 sm:py-3.5 bg-slate-50/50 dark:bg-[#111318]/50 shrink-0">
          <span className="text-[11px] text-slate-400">
            ID: <code className="font-mono text-[10px]">{task.id.slice(0, 10)}...</code>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161920] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
