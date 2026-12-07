export interface TaskAccessSubject {
  scope: string;
  createdById: string;
  assignedTo?: string | null;
  prodi?: string | null;
  kelas?: string | null;
  guildId?: string | null;
  members?: Array<{ userId: string }>;
}

export interface TaskViewerContext {
  prodi?: string | null;
  kelas?: string | null;
  roles?: readonly string[];
  guildId?: string | null;
}

export const SUPER_MANAGER_ROLES = ["ADMIN", "OWNER", "KETUA_ANGKATAN"] as const;

export const PRIVILEGED_TASK_ROLES = [
  "ADMIN",
  "OWNER",
  "KETUA_ANGKATAN",
  "PJ_KELAS",
  "PJ_MATKUL",
] as const;

export function hasSuperManagerRole(roles: readonly string[] = []): boolean {
  return roles.some((r) => (SUPER_MANAGER_ROLES as readonly string[]).includes(String(r)));
}

export function hasPrivilegedTaskRole(roles: readonly string[] = []): boolean {
  return roles.some((r) => (PRIVILEGED_TASK_ROLES as readonly string[]).includes(String(r)));
}

/**
 * Checks whether a user can manage a prodi/kelas-scoped resource:
 * - ADMIN / OWNER / KETUA_ANGKATAN can manage globally
 * - PJ_KELAS / PJ_MATKUL are restricted to their own prodi and (if specified) kelas
 */
export function canManageTargetScope(
  viewer: Pick<TaskViewerContext, "prodi" | "kelas" | "roles"> | null | undefined,
  targetProdi?: string | null,
  targetKelas?: string | null,
): boolean {
  const roles = (viewer?.roles ?? []).map(String);
  if (hasSuperManagerRole(roles)) return true;
  if (!hasPrivilegedTaskRole(roles)) return false;

  if (!targetProdi || !viewer?.prodi || viewer.prodi !== targetProdi) {
    return false;
  }
  if (targetKelas) {
    return Boolean(viewer.kelas && viewer.kelas === targetKelas);
  }
  return true;
}

/**
 * Checks whether an authenticated user is authorized to view, comment on, or read activity for a task.
 */
export function canAccessTask(
  task: TaskAccessSubject,
  userId: string,
  viewer?: TaskViewerContext | null,
): boolean {
  if (!userId) {
    return false;
  }

  if (task.scope === "PERSONAL") {
    return task.createdById === userId || task.assignedTo === userId;
  }

  if (task.scope === "GROUP") {
    return (
      task.createdById === userId ||
      Boolean(task.members?.some((member) => member.userId === userId))
    );
  }

  if (task.scope === "CLASS") {
    if (!viewer) {
      // Fail closed whenever class/prodi metadata is present without viewer context
      return !task.prodi && !task.kelas;
    }

    if (task.guildId && viewer.guildId && task.guildId !== viewer.guildId) {
      return false;
    }

    if (hasSuperManagerRole(viewer.roles)) {
      return true;
    }

    if (hasPrivilegedTaskRole(viewer.roles) && canManageTargetScope(viewer, task.prodi, task.kelas)) {
      return true;
    }

    // Student / default class matching (null on task means general/batch-wide within matched prodi)
    if (task.prodi && viewer.prodi !== task.prodi) {
      return false;
    }
    if (task.kelas && viewer.kelas !== task.kelas) {
      return false;
    }
    return true;
  }

  return false;
}

/**
 * Checks whether an authenticated user may add, toggle, reorder, or delete subtasks on a task.
 * CLASS subtasks are shared across the class so only managers/PJ roles matching scope may mutate them.
 */
export function canManageTaskSubtasks(
  task: TaskAccessSubject,
  userId: string,
  rolesOrViewer: readonly string[] | TaskViewerContext = [],
): boolean {
  if (!userId) return false;
  const viewer: TaskViewerContext = Array.isArray(rolesOrViewer)
    ? { roles: rolesOrViewer }
    : (rolesOrViewer as TaskViewerContext);

  if (task.scope === "CLASS") {
    const roles = (viewer.roles ?? []).map(String);
    if (hasSuperManagerRole(roles)) return true;
    if (!task.prodi && !task.kelas) {
      return hasPrivilegedTaskRole(roles);
    }
    return canManageTargetScope(viewer, task.prodi, task.kelas);
  }

  return canAccessTask(task, userId, viewer);
}

/**
 * Detects Prisma missing-table error (P2021) so core endpoints remain resilient before db push runs.
 */
export function isMissingTableError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "P2021",
  );
}
