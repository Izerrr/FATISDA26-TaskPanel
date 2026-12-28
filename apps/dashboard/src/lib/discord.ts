import { prisma } from "@/lib/prisma";
import type { Kelas, Prodi } from "@prisma/client";
import { partitionDiscordGuildMembers } from "@/lib/analytics-filters";

export type TaskPanelRole = "STUDENT" | "PJ_KELAS" | "PJ_MATKUL" | "KETUA_ANGKATAN" | "ADMIN" | "OWNER";

export interface DiscordMember {
  user: {
    id: string;
    username: string;
    global_name?: string | null;
    avatar: string | null;
    discriminator?: string;
    bot?: boolean;
  };
  nick: string | null;
  roles: string[];
}

export interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
}

export interface DiscordGuildDetails {
  id: string;
  name: string;
  icon: string | null;
  owner_id: string;
}

export interface BotChannelsConfig {
  briefing_default?: string;
  prodiBriefings?: Record<string, string>;
  classBriefings?: Record<string, string>;
}

export interface BotRolesConfig {
  admin?: string;
  ketuaAngkatan?: string;
  pjKelas?: string;
  pjMatkul?: string;
  informatika?: string;
  sainsData?: string;
  psdkuKebumen?: string;
  kelas?: Record<string, string>;
  prodiKelas?: Record<string, string>;
}

function getRoleId(envKey: string): string | null {
  const value = process.env[envKey];

  return value?.trim() ? value.trim() : null;
}

export function isValidDiscordSnowflake(value: unknown): value is string {
  return typeof value === "string" && /^\d{17,20}$/.test(value.trim());
}

function hasRole(discordRoles: string[], targetRoleId: string | null): boolean {
  return Boolean(targetRoleId && discordRoles.includes(targetRoleId));
}

async function loadGuildBotConfigs(guildId: string): Promise<{ channels: BotChannelsConfig; roles: BotRolesConfig }> {
  try {
    const rows = await prisma.systemSetting.findMany({
      where: {
        key: { in: [`bot_channels:${guildId}`, `bot_roles:${guildId}`] },
      },
      select: { key: true, value: true },
    });

    let channels: BotChannelsConfig = {};
    let roles: BotRolesConfig = {};
    for (const row of rows ?? []) {
      if (row.key === `bot_channels:${guildId}` && row.value) {
        channels = JSON.parse(row.value) as BotChannelsConfig;
      } else if (row.key === `bot_roles:${guildId}` && row.value) {
        roles = JSON.parse(row.value) as BotRolesConfig;
      }
    }
    return { channels, roles };
  } catch {
    return { channels: {}, roles: {} };
  }
}

export async function fetchGuildMembers(guildId: string): Promise<DiscordMember[]> {
  if (!isValidDiscordSnowflake(guildId)) {
    return [];
  }
  const botToken = process.env.DISCORD_BOT_TOKEN;

  if (!botToken) {
    console.error("[Discord] DISCORD_BOT_TOKEN belum tersedia");

    return [];
  }

  try {
    const allMembers: DiscordMember[] = [];
    let after: string | undefined;

    for (let page = 0; page < 10; page++) {
      const url = new URL(`https://discord.com/api/v10/guilds/${guildId}/members`);
      url.searchParams.set("limit", "1000");
      if (after) url.searchParams.set("after", after);

      const response = await fetch(url.toString(), {
        headers: {
          Authorization: `Bot ${botToken}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) {
        console.error("[Discord] fetchGuildMembers", response.status, await response.text());
        break;
      }

      const batch = (await response.json()) as DiscordMember[];
      if (!Array.isArray(batch) || batch.length === 0) {
        break;
      }

      allMembers.push(...batch);
      if (batch.length < 1000) {
        break;
      }
      after = batch[batch.length - 1]?.user?.id;
      if (!after) break;
    }

    return allMembers;
  } catch (error) {
    console.error("[Discord] fetchGuildMembers", error);

    return [];
  }
}

export async function fetchGuildMember(guildId: string, userId: string): Promise<DiscordMember | null> {
  if (!isValidDiscordSnowflake(guildId) || !isValidDiscordSnowflake(userId)) {
    return null;
  }
  const botToken = process.env.DISCORD_BOT_TOKEN;

  if (!botToken) {
    console.error("[Discord] DISCORD_BOT_TOKEN belum tersedia");

    return null;
  }

  try {
    const response = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${userId}`, {
      headers: {
        Authorization: `Bot ${botToken}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      console.error("[Discord] fetchGuildMember", response.status, await response.text());

      return null;
    }

    return (await response.json()) as DiscordMember;
  } catch (error) {
    console.error("[Discord] fetchGuildMember", error);

    return null;
  }
}

export async function fetchGuildDetails(guildId: string): Promise<DiscordGuildDetails | null> {
  if (!isValidDiscordSnowflake(guildId)) {
    return null;
  }
  const botToken = process.env.DISCORD_BOT_TOKEN;

  if (!botToken) {
    console.error("[Discord] DISCORD_BOT_TOKEN belum tersedia");

    return null;
  }

  try {
    const response = await fetch(`https://discord.com/api/v10/guilds/${guildId}`, {
      headers: {
        Authorization: `Bot ${botToken}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.error("[Discord] fetchGuildDetails", response.status, await response.text());

      return null;
    }

    return (await response.json()) as DiscordGuildDetails;
  } catch (error) {
    console.error("[Discord] fetchGuildDetails", error);

    return null;
  }
}

export async function fetchUserGuilds(accessToken: string): Promise<DiscordGuild[]> {
  try {
    const response = await fetch("https://discord.com/api/v10/users/@me/guilds", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.error("[Discord] fetchUserGuilds", response.status, await response.text());

      return [];
    }

    return (await response.json()) as DiscordGuild[];
  } catch (error) {
    console.error("[Discord] fetchUserGuilds", error);

    return [];
  }
}

function mappedRoles(discordRoles: string[], isGuildOwner: boolean, dbRoles?: BotRolesConfig): TaskPanelRole[] {
  const roles: TaskPanelRole[] = [];

  if (isGuildOwner) {
    roles.push("OWNER");
  }

  if (hasRole(discordRoles, dbRoles?.admin?.trim() || getRoleId("DISCORD_ROLE_ADMIN"))) {
    roles.push("ADMIN");
  }

  if (hasRole(discordRoles, dbRoles?.ketuaAngkatan?.trim() || getRoleId("DISCORD_ROLE_KETUA_ANGKATAN"))) {
    roles.push("KETUA_ANGKATAN");
  }

  if (hasRole(discordRoles, dbRoles?.pjKelas?.trim() || getRoleId("DISCORD_ROLE_PJ_KELAS"))) {
    roles.push("PJ_KELAS");
  }

  if (hasRole(discordRoles, dbRoles?.pjMatkul?.trim() || getRoleId("DISCORD_ROLE_PJ_MATKUL"))) {
    roles.push("PJ_MATKUL");
  }

  if (roles.length === 0) {
    roles.push("STUDENT");
  }

  return roles;
}

function mappedProdi(discordRoles: string[], dbRoles?: BotRolesConfig): Prodi | null {
  const psdkuRoleId =
    dbRoles?.psdkuKebumen?.trim() ||
    getRoleId("DISCORD_ROLE_INFORMATIKA_PSDKU_KEBUMEN") ||
    getRoleId("DISCORD_ROLE_PSDKU_KEBUMEN") ||
    getRoleId("DISCORD_ROLE_PSDKU");
  if (hasRole(discordRoles, psdkuRoleId)) {
    return "INFORMATIKA_PSDKU_KEBUMEN";
  }

  const inforRoleId =
    dbRoles?.informatika?.trim() ||
    getRoleId("DISCORD_ROLE_INFORMATIKA") ||
    getRoleId("DISCORD_ROLE_INFOR") ||
    getRoleId("DISCORD_ROLE_IF");
  if (hasRole(discordRoles, inforRoleId)) {
    return "INFORMATIKA";
  }

  const sainsDataRoleId =
    dbRoles?.sainsData?.trim() ||
    getRoleId("DISCORD_ROLE_SAINS_DATA") ||
    getRoleId("DISCORD_ROLE_SAINSDATA") ||
    getRoleId("DISCORD_ROLE_SD");
  if (hasRole(discordRoles, sainsDataRoleId)) {
    return "SAINS_DATA";
  }

  const universalKelasIds = new Set(
    [
      ...Object.values(dbRoles?.kelas ?? {}),
      getRoleId("DISCORD_ROLE_KELAS_A"),
      getRoleId("DISCORD_ROLE_KELAS_B"),
      getRoleId("DISCORD_ROLE_KELAS_C"),
      getRoleId("DISCORD_ROLE_KELAS_D"),
      getRoleId("DISCORD_ROLE_KELAS_E"),
    ].filter((id): id is string => Boolean(id?.trim())),
  );
  const inferred = new Set<Prodi>();
  for (const [key, roleId] of Object.entries(dbRoles?.prodiKelas ?? {})) {
    const cleanId = roleId?.trim();
    if (!cleanId || universalKelasIds.has(cleanId) || !discordRoles.includes(cleanId)) continue;
    if (key.startsWith("INFORMATIKA_PSDKU_KEBUMEN_")) inferred.add("INFORMATIKA_PSDKU_KEBUMEN");
    else if (key.startsWith("INFORMATIKA_")) inferred.add("INFORMATIKA");
    else if (key.startsWith("SAINS_DATA_")) inferred.add("SAINS_DATA");
  }
  if (inferred.size === 1) {
    return Array.from(inferred)[0];
  }

  return null;
}

function mappedKelas(discordRoles: string[], dbRoles?: BotRolesConfig): Kelas | null {
  const candidates: [Kelas, string[]][] = [
    ["A", ["DISCORD_ROLE_KELAS_A", "DISCORD_ROLE_A", "DISCORD_ROLE_INFORMATIKA_A", "DISCORD_ROLE_SAINS_DATA_A"]],
    ["B", ["DISCORD_ROLE_KELAS_B", "DISCORD_ROLE_B", "DISCORD_ROLE_INFORMATIKA_B", "DISCORD_ROLE_SAINS_DATA_B"]],
    ["C", ["DISCORD_ROLE_KELAS_C", "DISCORD_ROLE_C", "DISCORD_ROLE_INFORMATIKA_C", "DISCORD_ROLE_SAINS_DATA_C"]],
    ["D", ["DISCORD_ROLE_KELAS_D", "DISCORD_ROLE_D", "DISCORD_ROLE_INFORMATIKA_D", "DISCORD_ROLE_SAINS_DATA_D"]],
    ["E", ["DISCORD_ROLE_KELAS_E", "DISCORD_ROLE_E", "DISCORD_ROLE_INFORMATIKA_E", "DISCORD_ROLE_SAINS_DATA_E"]],
  ];

  for (const [kelas, envKeys] of candidates) {
    const dbSpecificIds = [
      dbRoles?.prodiKelas?.[`INFORMATIKA_${kelas}`]?.trim(),
      dbRoles?.prodiKelas?.[`SAINS_DATA_${kelas}`]?.trim(),
      dbRoles?.prodiKelas?.[`INFORMATIKA_PSDKU_KEBUMEN_${kelas}`]?.trim(),
      dbRoles?.kelas?.[kelas]?.trim(),
    ].filter((v): v is string => Boolean(v));

    if (dbSpecificIds.some((id) => discordRoles.includes(id))) {
      return kelas;
    }

    for (const key of envKeys) {
      if (hasRole(discordRoles, getRoleId(key))) {
        return kelas;
      }
    }
  }

  return null;
}

export async function syncCurrentUser(userId: string): Promise<void> {
  const configuredGuildId = process.env.DISCORD_GUILD_ID?.trim() || null;
  const candidateGuildIds = configuredGuildId
    ? [configuredGuildId]
    : ["1547427568599302287", "1509522755928985622"];

  let member: DiscordMember | null = null;
  let guild: DiscordGuildDetails | null = null;

  for (const gid of candidateGuildIds) {
    const [m, g] = await Promise.all([fetchGuildMember(gid, userId), fetchGuildDetails(gid)]);
    if (m && g) {
      member = m;
      guild = g;
      break;
    }
  }

  if (!member) {
    throw new Error("Akun Discord kamu tidak ditemukan di server FTSDUAENAM.");
  }

  if (!guild) {
    throw new Error("Server Discord FTSDUAENAM tidak dapat diakses oleh bot.");
  }

  const isPrimaryGuild = configuredGuildId ? guild.id === configuredGuildId : true;
  const { roles: dbRoles } = isPrimaryGuild
    ? await loadGuildBotConfigs(guild.id)
    : { roles: {} as BotRolesConfig };
  const discordRoles = member.roles ?? [];

  const isGuildOwner = isPrimaryGuild && guild.owner_id === member.user.id;
  const effectiveRoles = isPrimaryGuild ? mappedRoles(discordRoles, isGuildOwner, dbRoles) : (["STUDENT"] as TaskPanelRole[]);
  const effectiveProdi = isPrimaryGuild ? mappedProdi(discordRoles, dbRoles) : null;
  const effectiveKelas = isPrimaryGuild ? mappedKelas(discordRoles, dbRoles) : null;

  const avatar = member.user.avatar ? `https://cdn.discordapp.com/avatars/${member.user.id}/${member.user.avatar}.png` : null;
  const discordHandle = member.user.username;
  const defaultDisplayName = member.nick ?? member.user.global_name ?? member.user.username;

  const existingUser = await prisma.user.findFirst({
    where: {
      OR: [{ id: member.user.id }, { discordId: member.user.id }],
    },
  });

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
        discordRoles: isPrimaryGuild ? discordRoles : existingUser.discordRoles,
        roles: isPrimaryGuild ? effectiveRoles : existingUser.roles,
        prodi: effectiveProdi ?? existingUser.prodi,
        kelas: effectiveKelas ?? existingUser.kelas,
        hasAccessedApp: true,
        lastActiveAt: new Date(),
      },
    });
  } else {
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
        discordRoles: isPrimaryGuild ? discordRoles : [],
        roles: effectiveRoles,
        prodi: effectiveProdi,
        kelas: effectiveKelas,
        hasAccessedApp: true,
        lastLoginAt: new Date(),
        lastActiveAt: new Date(),
      },
    });
  }
}

export async function syncGuildMembers(guildId: string): Promise<DiscordMember[]> {
  const [members, guild, guildCfg] = await Promise.all([
    fetchGuildMembers(guildId),
    fetchGuildDetails(guildId),
    loadGuildBotConfigs(guildId),
  ]);
  const dbRoles = guildCfg.roles;

  if (!guild) {
    console.error(`[Discord] Tidak dapat mengambil detail guild ${guildId}`);
  }

  const configuredGuildId = process.env.DISCORD_GUILD_ID;
  const isFatisdaGuild = Boolean(configuredGuildId && guildId === configuredGuildId);
  if (members.length === 0) {
    return members;
  }

  const { humanMembers, botIds } = partitionDiscordGuildMembers(members);

  // Best-effort cleanup of previously synced Discord bot records that have no web activity or references
  if (botIds.length > 0) {
    try {
      await prisma.user.deleteMany({
        where: {
          OR: [{ id: { in: botIds } }, { discordId: { in: botIds } }],
          hasAccessedApp: false,
          googleId: null,
          email: null,
          createdTasks: { none: {} },
          assignedTasks: { none: {} },
          updatedVaults: { none: {} },
          taskComments: { none: {} },
          taskActivities: { none: {} },
          announcements: { none: {} },
          courseDiscussions: { none: {} },
          discussionReplies: { none: {} },
          feedbacks: { none: {} },
        },
      });
    } catch (cleanupErr) {
      console.warn("[Discord] Lewati cleanup bot sync:", cleanupErr);
    }
  }

  if (humanMembers.length === 0) {
    return humanMembers;
  }

  const memberIds = humanMembers.map((m) => m.user.id);
  const existingUsers = await prisma.user.findMany({
    where: {
      OR: [{ id: { in: memberIds } }, { discordId: { in: memberIds } }],
    },
    select: {
      id: true,
      discordId: true,
      username: true,
      name: true,
      avatar: true,
      avatarSource: true,
    },
  });

  const existingByDiscordId = new Map(
    existingUsers.flatMap((u) => {
      const entries: Array<[string, typeof u]> = [[u.id, u]];
      if (u.discordId) entries.push([u.discordId, u]);
      return entries;
    }),
  );

  const CHUNK_SIZE = 20;
  for (let i = 0; i < humanMembers.length; i += CHUNK_SIZE) {
    const chunk = humanMembers.slice(i, i + CHUNK_SIZE);
    await Promise.allSettled(
      chunk.map(async (member) => {
        const discordRoles = member.roles ?? [];
        const isGuildOwner = guild?.owner_id === member.user.id;
        const avatar = member.user.avatar ? `https://cdn.discordapp.com/avatars/${member.user.id}/${member.user.avatar}.png` : null;
        const discordHandle = member.user.username;
        const defaultDisplayName = member.nick ?? member.user.global_name ?? member.user.username;

        const newRoles = isFatisdaGuild ? mappedRoles(discordRoles, isGuildOwner, dbRoles) : (["STUDENT"] as TaskPanelRole[]);
        const newProdi = isFatisdaGuild ? mappedProdi(discordRoles, dbRoles) : null;
        const newKelas = isFatisdaGuild ? mappedKelas(discordRoles, dbRoles) : null;

        const existingUser = existingByDiscordId.get(member.user.id);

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
              ...(isFatisdaGuild
                ? {
                    discordRoles,
                    roles: newRoles,
                    ...(newProdi !== null ? { prodi: newProdi } : {}),
                    ...(newKelas !== null ? { kelas: newKelas } : {}),
                  }
                : {}),
            },
          });
        } else {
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
              discordRoles: isFatisdaGuild ? discordRoles : [],
              roles: newRoles,
              prodi: newProdi,
              kelas: newKelas,
            },
          });
        }
      }),
    );
  }

  return humanMembers;
}

export interface DiscordNotificationOptions {
  content?: string;
  roleIdToMention?: string | null;
  mentionText?: string | null;
  prodi?: string | null;
  kelas?: string | null;
}

export interface DiscordNotificationResult {
  success: boolean;
  method: "BOT_REST_API" | "WEBHOOK" | "NONE";
  status?: number;
  error?: string;
}

export async function resolveDiscordTaskRoute(
  guildId: string,
  prodi?: string | null,
  kelas?: string | null,
): Promise<{
  taskChannelId: string | null;
  roleIdToMention: string | null;
  roleSource: string;
}> {
  const effectiveGuildId = (guildId && guildId !== "default-guild" ? guildId : process.env.DISCORD_GUILD_ID) || guildId;
  const { channels, roles } = effectiveGuildId
    ? await loadGuildBotConfigs(effectiveGuildId)
    : { channels: {} as BotChannelsConfig, roles: {} as BotRolesConfig };

  const taskChannelId =
    (prodi && kelas ? channels.classBriefings?.[`${prodi}:${kelas}`]?.trim() : null) ||
    (prodi ? channels.prodiBriefings?.[prodi]?.trim() : null) ||
    (prodi && kelas ? process.env[`DISCORD_CHANNEL_ID_${prodi}_${kelas}`]?.trim() : null) ||
    (prodi ? process.env[`DISCORD_CHANNEL_ID_${prodi}`]?.trim() : null) ||
    (prodi === "INFORMATIKA_PSDKU_KEBUMEN"
      ? process.env.DISCORD_CHANNEL_ID_PSDKU?.trim() || process.env.DISCORD_CHANNEL_ID_PSDKU_KEBUMEN?.trim()
      : null) ||
    channels.briefing_default?.trim() ||
    process.env.DISCORD_CHANNEL_ID_TUGAS?.trim() ||
    process.env.DISCORD_CHANNEL_ID_JADWAL?.trim() ||
    process.env.TASK_CHANNEL_ID?.trim() ||
    null;

  let roleIdToMention: string | null = null;
  let roleSource = "none";

  if (kelas) {
    const prodiKelasKey = prodi ? `${prodi}_${kelas}` : null;
    if (prodiKelasKey && roles.prodiKelas?.[prodiKelasKey]?.trim()) {
      roleIdToMention = roles.prodiKelas[prodiKelasKey].trim();
      roleSource = `DB:prodiKelas:${prodiKelasKey}`;
    } else if (prodiKelasKey && process.env[`DISCORD_ROLE_${prodiKelasKey}`]?.trim()) {
      roleIdToMention = process.env[`DISCORD_ROLE_${prodiKelasKey}`]!.trim();
      roleSource = `DISCORD_ROLE_${prodiKelasKey}`;
    } else if (roles.kelas?.[kelas]?.trim()) {
      roleIdToMention = roles.kelas[kelas].trim();
      roleSource = `DB:kelas:${kelas}`;
    } else if (process.env[`DISCORD_ROLE_KELAS_${kelas}`]?.trim()) {
      roleIdToMention = process.env[`DISCORD_ROLE_KELAS_${kelas}`]!.trim();
      roleSource = `DISCORD_ROLE_KELAS_${kelas}`;
    } else if (process.env[`DISCORD_ROLE_${kelas}`]?.trim()) {
      roleIdToMention = process.env[`DISCORD_ROLE_${kelas}`]!.trim();
      roleSource = `DISCORD_ROLE_${kelas}`;
    }
  }

  return { taskChannelId, roleIdToMention, roleSource };
}

export async function sendDiscordNotification(guildId: string, embedDescription: string, options?: DiscordNotificationOptions): Promise<DiscordNotificationResult> {
  // Never send outbound Discord messages from Vercel Preview / staging environments
  if (process.env.VERCEL_ENV === "preview" || process.env.APP_ENV === "staging") {
    console.info("[Discord Notification] Suppressed in preview/staging environment.");
    return { success: false, method: "NONE", error: "Suppressed in preview/staging environment" };
  }

  const prodi = options?.prodi;
  const kelas = options?.kelas;

  // 1. Resolusi Target Channel ID (DB bot_channels -> env -> fallback)
  const { taskChannelId } = await resolveDiscordTaskRoute(guildId, prodi, kelas);

  // 2. Resolusi Webhook URL (jika kirim via Webhook)
  const webhookUrl =
    (prodi && kelas ? process.env[`DISCORD_WEBHOOK_URL_${prodi}_${kelas}`] : null) ||
    (prodi ? process.env[`DISCORD_WEBHOOK_URL_${prodi}`] : null) ||
    (prodi === "INFORMATIKA_PSDKU_KEBUMEN" ? process.env.DISCORD_WEBHOOK_URL_PSDKU || process.env.DISCORD_WEBHOOK_URL_PSDKU_KEBUMEN : null) ||
    process.env.DISCORD_WEBHOOK_URL ||
    null;

  const botToken = process.env.DISCORD_BOT_TOKEN;

  const safeRoleId = options?.roleIdToMention && isValidDiscordSnowflake(options.roleIdToMention)
    ? options.roleIdToMention.trim()
    : null;
  const rawMentionPrefix = safeRoleId
    ? `<@&${safeRoleId}> ${options?.mentionText ?? "Ada tugas kelas baru!"}\n`
    : (options?.content ?? "");
  const safeContent = rawMentionPrefix.trim().slice(0, 1950);

  const embedPayload = {
    title: "📋 Pengumuman Tugas Kuliah",
    description: embedDescription.slice(0, 4000),
    color: 0x1d4ed8,
    timestamp: new Date().toISOString(),
  };

  // 1. Kirim langsung via Bot Token jika Channel ID tugas tersedia
  if (isValidDiscordSnowflake(taskChannelId) && botToken) {
    try {
      const response = await fetch(`https://discord.com/api/v10/channels/${taskChannelId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bot ${botToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: safeContent || undefined,
          embeds: [embedPayload],
          allowed_mentions: {
            parse: [],
            roles: safeRoleId ? [safeRoleId] : [],
          },
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        return { success: true, method: "BOT_REST_API", status: response.status };
      }
      const errText = await response.text();
      console.warn("[Discord Bot Message] Gagal kirim via bot:", response.status, errText);

      if (!webhookUrl) {
        return { success: false, method: "BOT_REST_API", status: response.status, error: `Discord Bot API (${response.status}): ${errText}` };
      }
    } catch (error) {
      console.error("[Discord Bot Message]", error);
      if (!webhookUrl) {
        return { success: false, method: "BOT_REST_API", error: error instanceof Error ? error.message : String(error) };
      }
    }
  }

  // 2. Kirim via Webhook URL
  if (webhookUrl) {
    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: safeContent || undefined,
          username: "FTSDUAENAM TaskPanel",
          avatar_url: "https://cdn.discordapp.com/embed/avatars/0.png",
          embeds: [embedPayload],
          allowed_mentions: {
            parse: [],
            roles: safeRoleId ? [safeRoleId] : [],
          },
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (response.ok) {
        return { success: true, method: "WEBHOOK", status: response.status };
      }
      const errText = await response.text();
      console.error("[Discord Webhook]", response.status, errText);
      return { success: false, method: "WEBHOOK", status: response.status, error: `Discord Webhook (${response.status}): ${errText}` };
    } catch (error) {
      console.error("[Discord Webhook]", error);
      return { success: false, method: "WEBHOOK", error: error instanceof Error ? error.message : String(error) };
    }
  }

  return {
    success: false,
    method: "NONE",
    error: "Tidak ada DISCORD_CHANNEL_ID (dengan DISCORD_BOT_TOKEN) atau DISCORD_WEBHOOK_URL yang terkonfigurasi untuk prodi/kelas ini.",
  };
}
