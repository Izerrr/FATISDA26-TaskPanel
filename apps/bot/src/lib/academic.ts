import { GuildMember } from "discord.js";
import { Kelas, Prodi } from "../types.js";
import { prisma } from "./prisma.js";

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
  const generatedCode =
    words.length > 1
      ? words.map((w) => w[0]?.toUpperCase()).join("").slice(0, 6)
      : words[0]?.slice(0, 4).toUpperCase() || "MK";

  return prisma.course.create({
    data: {
      code: generatedCode,
      name: scheduleRef.courseName,
      prodi: targetProdi,
      kelas: targetKelas,
    },
  });
}
