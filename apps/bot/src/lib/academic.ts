import { GuildMember, User as DiscordUser } from "discord.js";
import { Kelas, Prodi, TaskStatus } from "../types.js";
import { isMissingTableError, prisma } from "./prisma.js";

export const VALID_TASK_STATUSES: TaskStatus[] = ["TODO", "WAITING", "IN_PROGRESS", "NEED_REVIEW", "DONE"];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "📌 TODO",
  WAITING: "⏸️ Waiting List",
  IN_PROGRESS: "⏳ In Progress",
  NEED_REVIEW: "👀 Need Review",
  DONE: "✅ Selesai (Done)",
};

export const PRODI_LABELS: Record<Prodi, string> = {
  INFORMATIKA: "Informatika (Surakarta)",
  SAINS_DATA: "Sains Data",
  INFORMATIKA_PSDKU_KEBUMEN: "Informatika PSDKU Kebumen",
};

export function getProdiLabel(prodi?: Prodi | string | null): string {
  if (!prodi) return "Belum Diatur";
  return PRODI_LABELS[prodi as Prodi] ?? prodi.replace(/_/g, " ");
}

/**
 * Matches Agama courses cleanly across all 6 religions + SEMUA/ALL.
 * Defaults to Islam when user has not explicitly picked another religion.
 */
export function matchesAgamaCourse(courseName: string, selectedAgama?: string | null): boolean {
  const norm = courseName.toLowerCase();
  if (!norm.includes("agama")) return true;

  const choice = (selectedAgama || "ISLAM").toUpperCase();
  if (choice === "ALL" || choice === "SEMUA") return true;
  if (choice === "KRISTEN") return norm.includes("kristen");
  if (choice === "KATHOLIK" || choice === "KATOLIK") return norm.includes("katholik") || norm.includes("katolik");
  if (choice === "BUDHA" || choice === "BUDDHA") return norm.includes("budha") || norm.includes("buddha");
  if (choice === "HINDU") return norm.includes("hindu");
  if (choice === "KONGHUCU") return norm.includes("konghucu") || norm.includes("khonghucu");
  return norm.includes("islam");
}

export const PRIVILEGED_TASKPANEL_ROLES = [
  "ADMIN",
  "OWNER",
  "KETUA_ANGKATAN",
  "PJ_KELAS",
  "PJ_MATKUL",
] as const;

export function hasTaskPanelPrivilege(roles?: string[] | null): boolean {
  if (!Array.isArray(roles)) return false;
  return roles.some((r) => (PRIVILEGED_TASKPANEL_ROLES as readonly string[]).includes(r));
}

export function memberHasDiscordAdminPerm(member: unknown): boolean {
  const m = member as GuildMember | null | undefined;
  if (!m?.permissions) return false;
  return m.permissions.has("ManageMessages") || m.permissions.has("ManageGuild");
}

/** Looks up user profile from DB by primary ID or discordId fallback. */
export async function findBotUser(discordUserId: string) {
  return prisma.user.findFirst({
    where: {
      OR: [{ id: discordUserId }, { discordId: discordUserId }],
    },
  });
}

/** Ensures a matching Course row exists for task creation, resolving code/name or Schedule reference. */
export async function resolveOrCreateCourse(
  matkulInput: string,
  targetProdi: Prodi,
  targetKelas: Kelas | null,
) {
  const q = matkulInput.trim();
  let matchedCourse = await prisma.course.findFirst({
    where: {
      OR: [
        { code: { equals: q, mode: "insensitive" } },
        { name: { contains: q, mode: "insensitive" } },
      ],
      prodi: targetProdi,
    },
  });

  if (matchedCourse) return matchedCourse;

  const scheduleRef = await prisma.schedule.findFirst({
    where: {
      courseName: { contains: q, mode: "insensitive" },
      prodi: targetProdi,
    },
  });

  if (!scheduleRef) return null;

  matchedCourse = await prisma.course.findFirst({
    where: {
      name: { equals: scheduleRef.courseName, mode: "insensitive" },
      prodi: targetProdi,
    },
  });

  if (matchedCourse) return matchedCourse;

  const words = scheduleRef.courseName.replace(/[^a-zA-Z0-9\s]/g, "").split(/\s+/).filter(Boolean);
  const baseCode =
    words.length > 1
      ? words.map((w) => w[0]?.toUpperCase()).join("").slice(0, 6)
      : words[0]?.slice(0, 4).toUpperCase() || "MK";

  for (let suffix = 1; suffix <= 50; suffix++) {
    const candidateCode = suffix === 1 ? baseCode : `${baseCode.slice(0, 8)}${suffix}`;
    try {
      return await prisma.course.create({
        data: {
          code: candidateCode,
          name: scheduleRef.courseName,
          prodi: targetProdi,
          kelas: targetKelas,
        },
      });
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === "P2002") {
        const raced = await prisma.course.findFirst({
          where: { name: { equals: scheduleRef.courseName, mode: "insensitive" }, prodi: targetProdi },
        });
        if (raced) return raced;
        continue;
      }
      throw err;
    }
  }

  return prisma.course.findFirst({
    where: { name: { equals: scheduleRef.courseName, mode: "insensitive" }, prodi: targetProdi },
  });
}

/**
 * Ensures a User record exists in PostgreSQL for a Discord user, linking by `id` or `discordId`.
 */
export async function ensureBotUser(
  discordUser: Pick<DiscordUser, "id" | "username" | "displayAvatarURL">,
  defaults?: { prodi?: Prodi; kelas?: Kelas | null; isPrivileged?: boolean },
) {
  const existing = await findBotUser(discordUser.id);
  if (existing) return existing;

  try {
    return await prisma.user.create({
      data: {
        id: discordUser.id,
        discordId: discordUser.id,
        username: discordUser.username,
        avatar: typeof discordUser.displayAvatarURL === "function" ? discordUser.displayAvatarURL() : null,
        prodi: defaults?.prodi ?? null,
        kelas: defaults?.kelas ?? null,
        roles: defaults?.isPrivileged ? ["PJ_KELAS"] : ["STUDENT"],
      },
    });
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "P2002") {
      const raced = await findBotUser(discordUser.id);
      if (raced) return raced;
    }
    throw err;
  }
}

/**
 * Normalizes user-supplied URLs to http/https only, rejecting dangerous schemes and userinfo.
 */
export function normalizeSafeHttpUrl(url?: string | null): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) return null;
  if (trimmed.startsWith("//") || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Updates a task status cleanly for both `/tugas-status` and interactive Discord buttons:
 * - CLASS tasks update per-user `TaskUserProgress` (or fallback to `Task.status` for PJ/Admin if table missing)
 * - PERSONAL / GROUP tasks update `Task.status` directly after permission verification.
 */
export async function updateTaskStatusForUser(
  taskId: string,
  userId: string,
  nextStatus: TaskStatus,
  canManageClass: boolean,
  userScope?: { prodi?: Prodi | null; kelas?: Kelas | null },
) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      course: true,
      members: { select: { userId: true } },
    },
  });

  if (!task) {
    return { ok: false as const, error: "Tugas tidak ditemukan." };
  }

  const isClassTask = task.scope === "CLASS";
  const isOwner = task.createdById === userId;
  const isGroupMember = task.scope === "GROUP" && (isOwner || task.members.some((m) => m.userId === userId));

  if (!isClassTask && !isOwner && !isGroupMember && task.assignedTo !== userId) {
    return { ok: false as const, error: "Kamu tidak memiliki izin mengubah status tugas ini." };
  }

  if (isClassTask && !canManageClass) {
    if (task.prodi && userScope?.prodi && task.prodi !== userScope.prodi) {
      return { ok: false as const, error: "Kamu tidak memiliki akses ke tugas prodi lain." };
    }
    if (task.kelas && userScope?.kelas && task.kelas !== userScope.kelas) {
      return { ok: false as const, error: "Kamu tidak memiliki akses ke tugas kelas lain." };
    }
  }

  if (isClassTask) {
    try {
      await prisma.taskUserProgress.upsert({
        where: { taskId_userId: { taskId: task.id, userId } },
        create: { taskId: task.id, userId, status: nextStatus },
        update: { status: nextStatus },
      });
    } catch (err) {
      if (isMissingTableError(err) && canManageClass) {
        await prisma.task.update({ where: { id: task.id }, data: { status: nextStatus } });
      } else {
        throw err;
      }
    }
  } else {
    await prisma.task.update({
      where: { id: task.id },
      data: { status: nextStatus },
    });
  }

  await prisma.taskActivity
    .create({
      data: {
        taskId: task.id,
        userId,
        action: "STATUS_CHANGED",
        oldValue: task.status,
        newValue: nextStatus,
      },
    })
    .catch(() => {});

  return { ok: true as const, task };
}

