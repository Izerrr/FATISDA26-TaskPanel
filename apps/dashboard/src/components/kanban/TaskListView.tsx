import { useMemo, useState, useEffect } from "react";
import {
  CheckCircle2,
  Circle,
  Clock3,
  AlertCircle,
  Pencil,
  Trash2,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Flame,
  CheckSquare,
  ListChecks,
  X,
} from "lucide-react";
import type { Task, TaskStatus } from "@/types";
import { formatCourseCode } from "@/lib/course-code";
import { formatDueDate, getUrgency } from "@/lib/due-date";

interface TaskListViewProps {
  tasks: Task[];
  onSelect: (task: Task) => void;
  onMoveStatus: (task: Task, newStatus: TaskStatus) => Promise<void>;
  onEdit?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  canModifyTask?: (task: Task) => boolean;
  canDeleteTask?: (task: Task) => boolean;
  onBulkStatusChange?: (tasks: Task[], newStatus: TaskStatus) => Promise<void>;
  onBulkDelete?: (tasks: Task[]) => Promise<void>;
  justMovedTaskId?: string | null;
}

const statusOptions: { value: TaskStatus; label: string; bg: string; text: string }[] = [
  { value: "TODO", label: "Todo", bg: "bg-slate-100 dark:bg-[#161920]", text: "text-slate-700 dark:text-slate-300" },
  { value: "WAITING", label: "Waiting List", bg: "bg-purple-50 dark:bg-purple-950/60", text: "text-purple-700 dark:text-purple-300" },
  { value: "IN_PROGRESS", label: "In Progress", bg: "bg-blue-50 dark:bg-[#2563EB]/15", text: "text-blue-700 dark:text-blue-300" },
  { value: "NEED_REVIEW", label: "Need Review", bg: "bg-amber-50 dark:bg-amber-950/60", text: "text-amber-700 dark:text-amber-300" },
  { value: "DONE", label: "Done", bg: "bg-emerald-50 dark:bg-emerald-950/60", text: "text-emerald-700 dark:text-emerald-300" },
];

export function TaskListView({
  tasks,
  onSelect,
  onMoveStatus,
  onEdit,
  onDelete,
  canModifyTask,
  canDeleteTask,
  onBulkStatusChange,
  onBulkDelete,
  justMovedTaskId,
}: TaskListViewProps) {
  const [filterTab, setFilterTab] = useState<"ALL" | "ACTIVE" | "DONE">("ALL");
  const [isExpanded, setIsExpanded] = useState(true);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  // Drop selected IDs that are no longer present in the filtered/current task list
  useEffect(() => {
    const validIds = new Set(tasks.map((t) => t.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    let list = [...tasks];

    if (filterTab === "ACTIVE") {
      list = list.filter((t) => t.status !== "DONE");
    } else if (filterTab === "DONE") {
      list = list.filter((t) => t.status === "DONE");
    }

    // Sort by deadline closest first; tasks without deadline come last
    return list.sort((a, b) => {
      if (a.status === "DONE" && b.status !== "DONE") return 1;
      if (a.status !== "DONE" && b.status === "DONE") return -1;

      if (a.dueDate && b.dueDate) {
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      }
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return 0;
    });
  }, [tasks, filterTab]);

  // Jika ada tugas yang baru saja dipindahkan ke filter ini di luar 5 teratas, otomatis buka agar terlihat
  useEffect(() => {
    if (justMovedTaskId && filteredTasks.some((t, idx) => t.id === justMovedTaskId && idx >= 5)) {
      setIsExpanded(true);
    }
  }, [justMovedTaskId, filteredTasks]);

  const hasExcess = filteredTasks.length > 5;
  const visibleTasks = hasExcess && !isExpanded ? filteredTasks.slice(0, 5) : filteredTasks;

  const handleTabChange = (tab: "ALL" | "ACTIVE" | "DONE") => {
    setFilterTab(tab);
    setIsExpanded(tab !== "DONE");
  };

  const activeCount = tasks.filter((t) => t.status !== "DONE").length;
  const doneCount = tasks.filter((t) => t.status === "DONE").length;
  const supportsBulk = Boolean(onBulkStatusChange || onBulkDelete);

  const selectedTasks = useMemo(() => tasks.filter((t) => selectedIds.has(t.id)), [tasks, selectedIds]);
  const deletableSelected = useMemo(
    () => ((canDeleteTask ?? canModifyTask) ? selectedTasks.filter((t) => (canDeleteTask ?? canModifyTask)!(t)) : selectedTasks),
    [selectedTasks, canDeleteTask, canModifyTask]
  );

  const allVisibleSelected = visibleTasks.length > 0 && visibleTasks.every((t) => selectedIds.has(t.id));

  const toggleSelectId = (taskId: string) => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const toggleSelectVisible = () => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleTasks.forEach((t) => next.delete(t.id));
      } else {
        visibleTasks.forEach((t) => next.add(t.id));
      }
      return next;
    });
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
    setConfirmBulkDelete(false);
  };

  const handleBulkStatus = async (status: TaskStatus) => {
    if (!onBulkStatusChange || selectedTasks.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      await onBulkStatusChange(selectedTasks, status);
      exitSelectionMode();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!onBulkDelete || deletableSelected.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      await onBulkDelete(deletableSelected);
      exitSelectionMode();
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* List Sub-filter Tabs + Multi-select toggle */}
      <div className="flex items-center justify-between gap-2 flex-wrap pb-1">
        <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white/70 dark:bg-[#111318]/70 p-1 backdrop-blur-sm overflow-x-auto max-w-full no-scrollbar">
          <button
            type="button"
            onClick={() => handleTabChange("ALL")}
            className={`shrink-0 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${filterTab === "ALL" ? "bg-liquid-accent text-white shadow-sm" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"}`}
          >
            Semua ({tasks.length})
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("ACTIVE")}
            className={`shrink-0 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${filterTab === "ACTIVE" ? "bg-liquid-accent text-white shadow-sm" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"}`}
          >
            <span className="hidden sm:inline">Aktif / Belum Selesai</span>
            <span className="sm:hidden">Aktif</span> ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("DONE")}
            className={`shrink-0 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${filterTab === "DONE" ? "bg-liquid-accent text-white shadow-sm" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"}`}
          >
            Selesai ({doneCount})
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {supportsBulk && filteredTasks.length > 0 && (
            <button
              type="button"
              onClick={() => (selectionMode ? exitSelectionMode() : setSelectionMode(true))}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                selectionMode
                  ? "border-liquid-accent bg-liquid-accent/10 text-liquid-accent dark:text-blue-300"
                  : "border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111318] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1B1F27]"
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span>{selectionMode ? "Tutup Pilih" : "Pilih Banyak"}</span>
            </button>
          )}
          <p className="hidden md:block text-[11px] text-slate-400 dark:text-slate-500">Diurutkan berdasarkan tenggat waktu terdekat</p>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectionMode && filteredTasks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-liquid-accent/25 bg-blue-50/70 dark:bg-[#2563EB]/15 px-3 py-2.5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleSelectVisible}
              className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111318] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B1F27] transition cursor-pointer"
            >
              {allVisibleSelected ? "Batal Pilih Semua" : "Pilih Semua Tampil"}
            </button>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {selectedTasks.length} tugas dipilih
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onBulkStatusChange && (
              <>
                <button
                  type="button"
                  disabled={selectedTasks.length === 0 || bulkBusy}
                  onClick={() => void handleBulkStatus("DONE")}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 px-2.5 py-1.5 text-[11px] font-bold text-white transition cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Selesai Semua</span>
                </button>
                <select
                  disabled={selectedTasks.length === 0 || bulkBusy}
                  value=""
                  onChange={(e) => {
                    const val = e.target.value as TaskStatus | "";
                    if (val) void handleBulkStatus(val);
                  }}
                  aria-label="Pindah status tugas terpilih"
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111318] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 outline-none disabled:opacity-45 cursor-pointer"
                >
                  <option value="">Pindah status...</option>
                  {statusOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </>
            )}

            {onBulkDelete && deletableSelected.length > 0 && (
              confirmBulkDelete ? (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkDelete()}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 px-2.5 py-1.5 text-[11px] font-bold text-white transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{bulkBusy ? "Menghapus..." : `Konfirmasi Hapus (${deletableSelected.length})`}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setConfirmBulkDelete(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-300 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus ({deletableSelected.length})</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={exitSelectionMode}
              title="Batal pilih banyak"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/80 dark:hover:bg-[#1B1F27] hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {filteredTasks.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white/70 dark:bg-[#111318]/70 p-10 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
            {filterTab === "DONE" ? "Belum ada tugas yang selesai." : filterTab === "ACTIVE" ? "Semua tugas aktif sudah diselesaikan!" : "Tidak ada tugas yang sesuai."}
          </p>
          <p className="mt-1 text-xs text-slate-400">{filterTab === "ACTIVE" ? "Kerja bagus! Waktunya istirahat." : "Tugas akan muncul di sini setelah dibuat."}</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-white/[0.08] rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-[#111318] shadow-sm overflow-hidden">
          {visibleTasks.map((task) => {
            const isDone = task.status === "DONE";
            const urgency = getUrgency(task.dueDate, task.status);
            const isHighlighted = justMovedTaskId === task.id;
            const isSelected = selectedIds.has(task.id);
            const canEdit = canModifyTask ? canModifyTask(task) : true;
            const canDelete = (canDeleteTask ?? canModifyTask) ? (canDeleteTask ?? canModifyTask)!(task) : true;
            const subtasks = task.subtasks ?? [];
            const doneSubtasks = subtasks.filter((s) => s.isDone).length;

            return (
              <div
                key={task.id}
                className={`group flex items-center justify-between gap-3 p-3.5 sm:p-4 transition-colors hover:bg-slate-50/80 dark:hover:bg-[#1B1F27]/50 ${
                  isSelected
                    ? "bg-blue-50/60 dark:bg-[#2563EB]/15"
                    : isHighlighted
                      ? "bg-emerald-50/40 dark:bg-emerald-950/30"
                      : ""
                }`}
              >
                {/* Checkbox & Main Info */}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {selectionMode && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectId(task.id)}
                      aria-label={`Pilih tugas ${task.title}`}
                      className="h-4 w-4 shrink-0 rounded border-slate-300 text-liquid-accent focus:ring-liquid-accent cursor-pointer"
                    />
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const nextStatus: TaskStatus = isDone ? "TODO" : "DONE";
                      void onMoveStatus(task, nextStatus);
                    }}
                    title={isDone ? "Tandai belum selesai" : "Tandai selesai"}
                    className="shrink-0 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition"
                  >
                    {isDone ? <CheckCircle2 className="h-5 w-5 text-emerald-500 fill-emerald-100 dark:fill-emerald-950/40" /> : <Circle className="h-5 w-5" />}
                  </button>

                  <div onClick={() => onSelect(task)} className="min-w-0 flex-1 cursor-pointer">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-sm font-semibold transition-colors group-hover:text-liquid-accent dark:group-hover:text-blue-400 ${isDone ? "line-through text-slate-400 dark:text-slate-500" : "text-slate-800 dark:text-slate-100"}`}
                      >
                        {task.title}
                      </span>

                      {/* Course badge */}
                      {task.course && <span className="inline-flex shrink-0 items-center rounded-lg border border-slate-200/60 dark:border-white/10 bg-slate-100 dark:bg-[#161920] px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">{formatCourseCode(task.course.code, task.course.name)}</span>}

                      {/* Scope tag */}
                      <span
                        className={`inline-flex shrink-0 items-center rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          task.scope === "CLASS"
                            ? "border-blue-200/60 dark:border-[#2563EB]/30 bg-blue-50 dark:bg-[#2563EB]/15 text-blue-700 dark:text-blue-300"
                            : task.scope === "GROUP"
                              ? "border-indigo-200/60 dark:border-indigo-800/50 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300"
                              : "border-violet-200/60 dark:border-violet-800/50 bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300"
                        }`}
                      >
                        {task.scope === "CLASS" ? "Kelas" : task.scope === "GROUP" ? "Kelompok" : "Personal"}
                      </span>
                    </div>

                    {/* Metadata line: Due date, Course name & Subtask progress */}
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                      {task.course?.name && <span className="truncate max-w-[220px]">{task.course.name}</span>}

                      {task.dueDate && (
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            urgency === "overdue" ? "text-rose-600 dark:text-rose-400 font-bold" : urgency === "dueSoon" ? "text-amber-600 dark:text-amber-400 font-bold" : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {urgency === "overdue" ? <AlertCircle className="h-3 w-3" /> : urgency === "dueSoon" ? <Flame className="h-3 w-3 animate-pulse" /> : <Clock3 className="h-3 w-3" />}
                          <span>
                            {urgency === "overdue" ? "Terlewat: " : ""}
                            {formatDueDate(task.dueDate)}
                          </span>
                        </span>
                      )}

                      {subtasks.length > 0 && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                            doneSubtasks === subtasks.length
                              ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                              : "bg-slate-100 dark:bg-[#161920] text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          <CheckSquare className="h-3 w-3" />
                          <span>
                            {doneSubtasks}/{subtasks.length}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Actions: Status Dropdown & Buttons */}
                <div className="flex items-center gap-2 shrink-0">
                  {/* Status Dropdown */}
                  <select
                    value={task.status}
                    onChange={(e) => {
                      void onMoveStatus(task, e.target.value as TaskStatus);
                    }}
                    className={`rounded-xl border-none px-2 py-1 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-bold outline-none cursor-pointer shrink-0 ${statusOptions.find((o) => o.value === task.status)?.bg} ${statusOptions.find((o) => o.value === task.status)?.text}`}
                  >
                    {statusOptions.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#111318] text-slate-800 dark:text-slate-100">
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {/* Edit action */}
                  {onEdit && canEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(task)}
                      title="Edit tugas"
                      className="hidden sm:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1B1F27] hover:text-slate-600 dark:hover:text-slate-200 transition"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {/* Delete action */}
                  {onDelete && canDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(task)}
                      title="Hapus tugas"
                      className="hidden sm:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 dark:hover:text-rose-400 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {/* Chevron to view detail */}
                  <button type="button" onClick={() => onSelect(task)} title="Buka detail tugas" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1B1F27] hover:text-slate-600 dark:hover:text-slate-200 transition">
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasExcess && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111318] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1B1F27] transition active:scale-95 cursor-pointer shadow-sm"
          >
            {isExpanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                <span>Sembunyikan ({filteredTasks.length - 5} tugas)</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                <span>Lihat {filteredTasks.length - 5} tugas lainnya</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
