import { Guild, GuildMember } from "discord.js";
import { Kelas as PrismaKelas, Prodi as PrismaProdi, Role as PrismaRole } from "@prisma/client";
import { prisma } from "./prisma.js";
import { Kelas, Prodi, TaskPanelRole } from "../types.js";
import {
  EffectiveRolesConfig,
  getEffectiveGuildRoles,
  hasEffectiveRoleMappings,
  isAuthorizedGuild,
  mapDiscordMemberKelas,
  mapDiscordMemberProdi,
  mapDiscordMemberRoles,
  resolveEffectiveRolesConfig,
} from "./roles.js";

export function hasRoleMappingsConfigured(cfg?: EffectiveRolesConfig): boolean {
  return hasEffectiveRoleMappings(cfg ?? resolveEffectiveRolesConfig({}, process.env));
}

export function mappedRoles(discordRoles: string[], isGuildOwner: boolean, cfg?: EffectiveRolesConfig): TaskPanelRole[] {
  return mapDiscordMemberRoles(discordRoles, isGuildOwner, cfg ?? resolveEffectiveRolesConfig({}, process.env));
}

export function mappedProdi(discordRoles: string[], cfg?: EffectiveRolesConfig): Prodi | null {
  return mapDiscordMemberProdi(discordRoles, cfg ?? resolveEffectiveRolesConfig({}, process.env));
}

export function mappedKelas(discordRoles: string[], cfg?: EffectiveRolesConfig): Kelas | null {
  return mapDiscordMemberKelas(discordRoles, cfg ?? resolveEffectiveRolesConfig({}, process.env));
}

export async function syncGuildToDatabase(guild: Guild) {
  if (!isAuthorizedGuild(guild.id)) return;
  try {
    await prisma.guild.upsert({
      where: { id: guild.id },
      create: {
        id: guild.id,
        name: guild.name,
        icon: guild.icon ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png` : null,
      },
      update: {
        name: guild.name,
        icon: guild.icon ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png` : null,
      },
    });
  } catch (error) {
    console.error(`[Sync] Gagal menyinkronkan guild ${guild.id}:`, error);
  }
}

interface ExistingSyncUser {
  id: string;
  discordId: string | null;
  username: string;
  name: string | null;
  avatar: string | null;
  avatarSource: string | null;
  prodi: Prodi | null;
  kelas: Kelas | null;
}

const SYNC_USER_SELECT = {
  id: true,
  discordId: true,
  username: true,
  name: true,
  avatar: true,
  avatarSource: true,
  prodi: true,
  kelas: true,
} as const;

async function upsertSyncedMember(
  member: GuildMember,
  existingUser: ExistingSyncUser | null,
  rolesCfg: EffectiveRolesConfig,
) {
  if (!isAuthorizedGuild(member.guild.id)) return;
  const discordRoles = member.roles.cache.map((r) => r.id);
  const isGuildOwner = member.guild.ownerId === member.user.id;
  const avatar = member.user.avatar ? `https://cdn.discordapp.com/avatars/${member.user.id}/${member.user.avatar}.png` : null;
  const discordHandle = member.user.username;
  const defaultDisplayName = member.nickname ?? member.user.globalName ?? member.user.username;
  const nextProdi = mappedProdi(discordRoles, rolesCfg) as PrismaProdi | null;
  const nextKelas = mappedKelas(discordRoles, rolesCfg) as PrismaKelas | null;
  const shouldSyncRoles = hasRoleMappingsConfigured(rolesCfg);
  const nextRoles = mappedRoles(discordRoles, isGuildOwner, rolesCfg) as PrismaRole[];

  if (existingUser) {
    const useDiscordAvatar = existingUser.avatarSource !== "google" || !existingUser.avatar;

    await prisma.user.update({
      where: { id: existingUser.id },
      data: {
        discordId: member.user.id,
        discordUsername: discordHandle,
        discordAvatar: avatar,
        name: existingUser.name ?? defaultDisplayName,
        username: existingUser.username || discordHandle,
        avatar: useDiscordAvatar ? (avatar ?? existingUser.avatar) : existingUser.avatar,
        discordRoles,
        ...(shouldSyncRoles ? { roles: nextRoles } : {}),
        ...(nextProdi !== null ? { prodi: nextProdi } : {}),
        ...(nextKelas !== null ? { kelas: nextKelas } : {}),
      },
    });
    return;
  }

  await prisma.user.create({
    data: {
      id: member.user.id,
      discordId: member.user.id,
      discordUsername: discordHandle,
      discordAvatar: avatar,
      avatarSource: "discord",
      name: defaultDisplayName,
      username: discordHandle,
      avatar,
      discordRoles,
      roles: nextRoles,
      prodi: nextProdi,
      kelas: nextKelas,
    },
  });
}

export async function syncMemberToDatabase(member: GuildMember) {
  if (member.user.bot || !isAuthorizedGuild(member.guild.id)) return;

  try {
    const [existingUser, rolesCfg] = await Promise.all([
      prisma.user.findFirst({
        where: {
          OR: [{ id: member.user.id }, { discordId: member.user.id }],
        },
        select: SYNC_USER_SELECT,
      }),
      getEffectiveGuildRoles(member.guild.id),
    ]);

    await upsertSyncedMember(member, existingUser, rolesCfg);
  } catch (error) {
    console.error(`[Sync] Gagal menyinkronkan member ${member.user.tag}:`, error);
  }
}

export async function syncAllGuildMembers(guild: Guild): Promise<number> {
  if (!isAuthorizedGuild(guild.id)) return 0;
  await syncGuildToDatabase(guild);

  const [members, rolesCfg] = await Promise.all([guild.members.fetch(), getEffectiveGuildRoles(guild.id)]);
  const nonBotMembers = Array.from(members.values()).filter((member) => !member.user.bot);
  if (nonBotMembers.length === 0) {
    return 0;
  }

  const memberIds = nonBotMembers.map((member) => member.user.id);
  const existingUsers = await prisma.user.findMany({
    where: {
      OR: [{ id: { in: memberIds } }, { discordId: { in: memberIds } }],
    },
    select: SYNC_USER_SELECT,
  });

  const existingByDiscordId = new Map<string, ExistingSyncUser>();
  for (const user of existingUsers) {
    existingByDiscordId.set(user.id, user);
    if (user.discordId) {
      existingByDiscordId.set(user.discordId, user);
    }
  }

  const CHUNK_SIZE = 20;
  let count = 0;

  for (let i = 0; i < nonBotMembers.length; i += CHUNK_SIZE) {
    const chunk = nonBotMembers.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map(async (member) => {
        try {
          await upsertSyncedMember(member, existingByDiscordId.get(member.user.id) ?? null, rolesCfg);
          count++;
        } catch (error) {
          console.error(`[Sync] Gagal menyinkronkan member ${member.user.tag}:`, error);
        }
      }),
    );
  }

  return count;
}
