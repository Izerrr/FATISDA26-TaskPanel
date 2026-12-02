import { Guild, TextBasedChannel } from "discord.js";
import { Kelas, Prodi } from "../types.js";
import { prisma } from "./prisma.js";
import { getModLogChannelId } from "./modLog.js";

export type GuildChannelSlot =
  | "welcome"
  | "rules"
  | "info"
  | "roles"
  | "chat"
  | "suggest"
  | "stay_voice"
  | "briefing_default";

export interface GuildChannelsConfig {
  welcome?: string;
  rules?: string;
  info?: string;
  roles?: string;
  chat?: string;
  suggest?: string;
  stay_voice?: string;
  briefing_default?: string;
  classBriefings?: Record<string, string>;
}

function configKey(guildId: string): string {
  return `bot_channels:${guildId}`;
}

export async function getGuildChannelsConfig(guildId: string): Promise<GuildChannelsConfig> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: configKey(guildId) } });
    if (row?.value) {
      const parsed = JSON.parse(row.value) as GuildChannelsConfig;
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    // Fallback empty
  }
  return {};
}

export async function updateGuildChannelSlot(
  guildId: string,
  slot: GuildChannelSlot | `class:${Prodi}:${Kelas}`,
  channelId: string | null,
  updatedById?: string,
): Promise<GuildChannelsConfig> {
  const current = await getGuildChannelsConfig(guildId);
  if (slot.startsWith("class:")) {
    const classKey = slot.slice("class:".length);
    const nextMap = { ...(current.classBriefings ?? {}) };
    if (channelId) nextMap[classKey] = channelId;
    else delete nextMap[classKey];
    current.classBriefings = nextMap;
  } else {
    const k = slot as GuildChannelSlot;
    if (channelId) current[k] = channelId;
    else delete current[k];
  }

  await prisma.systemSetting.upsert({
    where: { key: configKey(guildId) },
    create: {
      key: configKey(guildId),
      value: JSON.stringify(current),
      description: `Konfigurasi channel ID bot untuk guild ${guildId}`,
      updatedById: updatedById ?? null,
    },
    update: {
      value: JSON.stringify(current),
      updatedById: updatedById ?? null,
    },
  });

  return current;
}

/**
 * Resolves a guild channel ID checking DB overrides first, then env vars, then optional name hints.
 */
export async function resolveConfiguredChannelId(
  guild: Guild | null | undefined,
  slot: GuildChannelSlot,
): Promise<string | null> {
  const guildId = guild?.id || process.env.DISCORD_GUILD_ID;
  const dbCfg = guildId ? await getGuildChannelsConfig(guildId) : {};

  if (slot === "welcome") {
    return (
      dbCfg.welcome ||
      process.env.WELCOME_CHANNEL_ID?.trim() ||
      process.env.DISCORD_CHANNEL_ID_WELCOME?.trim() ||
      guild?.systemChannelId ||
      guild?.channels.cache.find((c) => c.isTextBased() && /^(welcome|selamat-datang)$/i.test(c.name))?.id ||
      null
    );
  }
  if (slot === "rules") {
    return (
      dbCfg.rules ||
      process.env.RULES_CHANNEL_ID?.trim() ||
      guild?.rulesChannelId ||
      guild?.channels.cache.find((c) => c.isTextBased() && /^(rules|peraturan)$/i.test(c.name))?.id ||
      null
    );
  }
  if (slot === "info") {
    return (
      dbCfg.info ||
      process.env.INFO_CHANNEL_ID?.trim() ||
      guild?.channels.cache.find((c) => c.isTextBased() && /^(info|announcements?|pengumuman)$/i.test(c.name))?.id ||
      null
    );
  }
  if (slot === "roles") {
    return (
      dbCfg.roles ||
      process.env.ROLES_CHANNEL_ID?.trim() ||
      guild?.channels.cache.find((c) => c.isTextBased() && /^(roles?|ambil-role)$/i.test(c.name))?.id ||
      null
    );
  }
  if (slot === "chat") {
    return (
      dbCfg.chat ||
      process.env.CHAT_CHANNEL_ID?.trim() ||
      guild?.channels.cache.find((c) => c.isTextBased() && /^(general|chat|obrolan)$/i.test(c.name))?.id ||
      null
    );
  }
  if (slot === "suggest") {
    return (
      dbCfg.suggest ||
      process.env.SUGGEST_CHANNEL_ID?.trim() ||
      process.env.DISCORD_CHANNEL_ID_SUGGEST?.trim() ||
      guild?.channels.cache.find((c) => c.isTextBased() && /^(suggestions?|saran)$/i.test(c.name))?.id ||
      null
    );
  }
  if (slot === "stay_voice") {
    return dbCfg.stay_voice || process.env.STAY_VOICE_CHANNEL_ID?.trim() || null;
  }
  return (
    dbCfg.briefing_default ||
    process.env.DISCORD_CHANNEL_ID_JADWAL?.trim() ||
    process.env.DISCORD_CHANNEL_ID_TUGAS?.trim() ||
    null
  );
}

/**
 * Resolves the target channel ID for Morning Briefing / Next-Class / Deadline notifications.
 * Order: DB class override -> env PRODI_KELAS -> env PRODI -> env KELAS -> DB default -> env JADWAL/TUGAS.
 */
export async function resolveBriefingChannelId(
  prodi?: string | null,
  kelas?: string | null,
  guildIdOverride?: string | null,
): Promise<string | null> {
  const guildId = guildIdOverride || process.env.DISCORD_GUILD_ID;
  const dbCfg = guildId ? await getGuildChannelsConfig(guildId) : {};

  if (prodi && kelas) {
    const dbClass = dbCfg.classBriefings?.[`${prodi}:${kelas}`]?.trim();
    if (dbClass) return dbClass;

    const specificEnv = process.env[`DISCORD_CHANNEL_ID_${prodi}_${kelas}`]?.trim();
    if (specificEnv) return specificEnv;
  }
  if (prodi) {
    const byProdi = process.env[`DISCORD_CHANNEL_ID_${prodi}`]?.trim();
    if (byProdi) return byProdi;
  }
  if (kelas) {
    const byKelas = process.env[`DISCORD_CHANNEL_ID_KELAS_${kelas}`]?.trim();
    if (byKelas) return byKelas;
  }
  return (
    dbCfg.briefing_default ||
    process.env.DISCORD_CHANNEL_ID_JADWAL?.trim() ||
    process.env.DISCORD_CHANNEL_ID_TUGAS?.trim() ||
    null
  );
}

export async function resolveAllChannelAudit(guild: Guild) {
  const modLogId = await getModLogChannelId(guild.id);
  const dbCfg = await getGuildChannelsConfig(guild.id);

  const slots: Array<{ key: string; label: string; id: string | null }> = [
    { key: "welcome", label: "Welcome Channel", id: await resolveConfiguredChannelId(guild, "welcome") },
    { key: "rules", label: "Rules Channel", id: await resolveConfiguredChannelId(guild, "rules") },
    { key: "info", label: "Info / Pengumuman", id: await resolveConfiguredChannelId(guild, "info") },
    { key: "roles", label: "Roles Channel", id: await resolveConfiguredChannelId(guild, "roles") },
    { key: "chat", label: "Chat Umum", id: await resolveConfiguredChannelId(guild, "chat") },
    { key: "suggest", label: "Suggestions (/suggest)", id: await resolveConfiguredChannelId(guild, "suggest") },
    { key: "modlog", label: "Mod Log (/modlog)", id: modLogId },
    { key: "stay_voice", label: "Stay Voice (/stay)", id: await resolveConfiguredChannelId(guild, "stay_voice") },
    { key: "briefing_default", label: "Briefing / Tugas Default", id: await resolveConfiguredChannelId(guild, "briefing_default") },
  ];

  const classTargets: Array<{ prodi: Prodi; kelas: Kelas }> = [
    { prodi: "INFORMATIKA", kelas: "A" },
    { prodi: "INFORMATIKA", kelas: "B" },
    { prodi: "INFORMATIKA", kelas: "C" },
    { prodi: "INFORMATIKA", kelas: "D" },
    { prodi: "SAINS_DATA", kelas: "A" },
    { prodi: "SAINS_DATA", kelas: "B" },
    { prodi: "INFORMATIKA_PSDKU_KEBUMEN", kelas: "A" },
  ];

  const classSlots = await Promise.all(
    classTargets.map(async (t) => ({
      label: `${t.prodi} Kelas ${t.kelas}`,
      id: await resolveBriefingChannelId(t.prodi, t.kelas, guild.id),
      explicitDb: dbCfg.classBriefings?.[`${t.prodi}:${t.kelas}`] ?? null,
    })),
  );

  return { slots, classSlots };
}

export async function fetchGuildChannelSafe(guild: Guild, channelId: string | null): Promise<TextBasedChannel | null> {
  if (!channelId) return null;
  const ch = guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
  return ch && ch.isTextBased() ? ch : null;
}
