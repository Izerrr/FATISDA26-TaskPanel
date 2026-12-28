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
  /** 1 Prodi = 1 Notifier Channel (recommended server layout). */
  prodiBriefings?: Partial<Record<Prodi, string>>;
  /** Optional per-Prodi-per-Kelas override if a class ever uses a separate channel. */
  classBriefings?: Record<string, string>;
}

export const PRODI_NOTIFIER_TARGETS: ReadonlyArray<{ prodi: Prodi; label: string; hintRegex: RegExp }> = [
  {
    prodi: "INFORMATIKA",
    label: "Notifier Informatika (A–D)",
    hintRegex: /(notifier[-_\s]?informatika|tugas[-_\s]?informatika)/i,
  },
  {
    prodi: "SAINS_DATA",
    label: "Notifier Sains Data (A–B)",
    hintRegex: /(notifier[-_\s]?(sadat|sains[-_\s]?data)|tugas[-_\s]?(sadat|sains))/i,
  },
  {
    prodi: "INFORMATIKA_PSDKU_KEBUMEN",
    label: "Notifier PSDKU Kebumen (A)",
    hintRegex: /(notifier[-_\s]?psdku|tugas[-_\s]?psdku|kebumen)/i,
  },
];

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
  slot: GuildChannelSlot | `prodi:${Prodi}` | `class:${Prodi}:${Kelas}`,
  channelId: string | null,
  updatedById?: string,
): Promise<GuildChannelsConfig> {
  const current = await getGuildChannelsConfig(guildId);

  if (slot.startsWith("prodi:")) {
    const prodiKey = slot.slice("prodi:".length) as Prodi;
    const nextProdiMap: Partial<Record<Prodi, string>> = { ...(current.prodiBriefings ?? {}) };
    if (channelId) nextProdiMap[prodiKey] = channelId;
    else delete nextProdiMap[prodiKey];
    current.prodiBriefings = nextProdiMap;
  } else if (slot.startsWith("class:")) {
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

function findTextChannelByPattern(guild: Guild | null | undefined, pattern: RegExp): string | null {
  if (!guild) return null;
  return (
    guild.channels.cache.find((c) => c.isTextBased() && !c.isThread() && pattern.test(c.name))?.id ?? null
  );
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
      findTextChannelByPattern(guild, /(^|[-・\s])(welcome|selamat-datang)$/i)
    );
  }
  if (slot === "rules") {
    return (
      dbCfg.rules ||
      process.env.RULES_CHANNEL_ID?.trim() ||
      guild?.rulesChannelId ||
      findTextChannelByPattern(guild, /(^|[-・\s])(rules|peraturan)$/i)
    );
  }
  if (slot === "info") {
    return (
      dbCfg.info ||
      process.env.INFO_CHANNEL_ID?.trim() ||
      findTextChannelByPattern(guild, /(^|[-・\s])(info|announcements?|pengumuman)$/i)
    );
  }
  if (slot === "roles") {
    return (
      dbCfg.roles ||
      process.env.ROLES_CHANNEL_ID?.trim() ||
      findTextChannelByPattern(guild, /(^|[-・\s])(roles?|ambil-role)$/i)
    );
  }
  if (slot === "chat") {
    return (
      dbCfg.chat ||
      process.env.CHAT_CHANNEL_ID?.trim() ||
      findTextChannelByPattern(guild, /(^|[-・\s])(general|chat|obrolan)$/i)
    );
  }
  if (slot === "suggest") {
    return (
      dbCfg.suggest ||
      process.env.SUGGEST_CHANNEL_ID?.trim() ||
      process.env.DISCORD_CHANNEL_ID_SUGGEST?.trim() ||
      findTextChannelByPattern(guild, /(^|[-・\s])(suggestions?|saran)$/i)
    );
  }
  if (slot === "stay_voice") {
    return (
      dbCfg.stay_voice ||
      process.env.STAY_VOICE_CHANNEL_ID?.trim() ||
      guild?.channels.cache.find((c) => c.isVoiceBased() && /voice\s*tugas/i.test(c.name))?.id ||
      null
    );
  }
  return (
    dbCfg.briefing_default ||
    process.env.DISCORD_CHANNEL_ID_JADWAL?.trim() ||
    process.env.DISCORD_CHANNEL_ID_TUGAS?.trim() ||
    findTextChannelByPattern(guild, /(^|[-・\s])tugas$/i)
  );
}

/**
 * Resolves the Prodi notifier channel (`1 Prodi = 1 Notifier Channel`).
 * Priority: DB prodiBriefings -> env DISCORD_CHANNEL_ID_{PRODI} -> guild channel name hint.
 */
export function resolveProdiHintChannelId(guild: Guild | null | undefined, prodi: Prodi): string | null {
  const target = PRODI_NOTIFIER_TARGETS.find((item) => item.prodi === prodi);
  if (!target || !guild) return null;
  if (prodi === "INFORMATIKA") {
    return (
      guild.channels.cache.find(
        (c) =>
          c.isTextBased() &&
          !c.isThread() &&
          target.hintRegex.test(c.name) &&
          !/psdku|kebumen/i.test(c.name),
      )?.id ?? null
    );
  }
  return findTextChannelByPattern(guild, target.hintRegex);
}

/**
 * Resolves the target channel ID for Morning Briefing / Next-Class / Deadline notifications.
 * Follows `1 Prodi = 1 Notifier Channel`, with optional per-class override when explicitly set:
 * 1. Explicit DB class override (`classBriefings["PRODI:KELAS"]`)
 * 2. DB Prodi Notifier (`prodiBriefings[prodi]`)
 * 3. Env `DISCORD_CHANNEL_ID_{PRODI}`
 * 4. Auto-detected guild channel (`#tugas-notifier-informatika`, `#tugas-notifier-sadat`, `#tugas-notifier-psdku`)
 * 5. Legacy env `DISCORD_CHANNEL_ID_{PRODI}_{KELAS}` / `DISCORD_CHANNEL_ID_KELAS_{KELAS}`
 * 6. Default briefing channel (`briefing_default` / `DISCORD_CHANNEL_ID_JADWAL` / `DISCORD_CHANNEL_ID_TUGAS`)
 */
export async function resolveBriefingChannelId(
  prodi?: string | null,
  kelas?: string | null,
  guildIdOverride?: string | null,
  guild?: Guild | null,
): Promise<string | null> {
  const guildId = guild?.id || guildIdOverride || process.env.DISCORD_GUILD_ID;
  const dbCfg = guildId ? await getGuildChannelsConfig(guildId) : {};

  if (prodi && kelas) {
    const dbClass = dbCfg.classBriefings?.[`${prodi}:${kelas}`]?.trim();
    if (dbClass) return dbClass;
  }

  if (prodi) {
    const dbProdi = dbCfg.prodiBriefings?.[prodi as Prodi]?.trim();
    if (dbProdi) return dbProdi;

    const envProdi =
      process.env[`DISCORD_CHANNEL_ID_${prodi}`]?.trim() ||
      (prodi === "INFORMATIKA_PSDKU_KEBUMEN"
        ? process.env.DISCORD_CHANNEL_ID_PSDKU_KEBUMEN?.trim() || process.env.DISCORD_CHANNEL_ID_PSDKU?.trim()
        : undefined);
    if (envProdi) return envProdi;

    const hintId = resolveProdiHintChannelId(guild, prodi as Prodi);
    if (hintId) return hintId;
  }

  if (prodi && kelas) {
    const specificEnv = process.env[`DISCORD_CHANNEL_ID_${prodi}_${kelas}`]?.trim();
    if (specificEnv) return specificEnv;
  }

  if (kelas) {
    const byKelas = process.env[`DISCORD_CHANNEL_ID_KELAS_${kelas}`]?.trim();
    if (byKelas) return byKelas;
  }

  return (
    dbCfg.briefing_default ||
    process.env.DISCORD_CHANNEL_ID_JADWAL?.trim() ||
    process.env.DISCORD_CHANNEL_ID_TUGAS?.trim() ||
    process.env.TASK_CHANNEL_ID?.trim() ||
    findTextChannelByPattern(guild, /(^|[-・\s])tugas$/i)
  );
}

export async function resolveAllChannelAudit(guild: Guild) {
  const modLogId = await getModLogChannelId(guild.id);
  const dbCfg = await getGuildChannelsConfig(guild.id);

  const slots: Array<{ key: string; label: string; id: string | null; optional?: boolean }> = [
    { key: "welcome", label: "Welcome Channel", id: await resolveConfiguredChannelId(guild, "welcome") },
    { key: "rules", label: "Rules Channel", id: await resolveConfiguredChannelId(guild, "rules") },
    { key: "info", label: "Info / Pengumuman", id: await resolveConfiguredChannelId(guild, "info") },
    { key: "suggest", label: "Suggestions (/suggest)", id: await resolveConfiguredChannelId(guild, "suggest") },
    { key: "modlog", label: "Mod Log (/modlog)", id: modLogId },
    { key: "briefing_default", label: "Briefing / Tugas Default", id: await resolveConfiguredChannelId(guild, "briefing_default") },
    { key: "stay_voice", label: "Stay Voice (/stay)", id: await resolveConfiguredChannelId(guild, "stay_voice"), optional: true },
    { key: "chat", label: "Chat Umum (Link Welcome, Opsional)", id: await resolveConfiguredChannelId(guild, "chat"), optional: true },
    { key: "roles", label: "Channel Roles (Opsional)", id: await resolveConfiguredChannelId(guild, "roles"), optional: true },
  ];

  const prodiSlots = await Promise.all(
    PRODI_NOTIFIER_TARGETS.map(async (target) => ({
      prodi: target.prodi,
      label: target.label,
      id: await resolveBriefingChannelId(target.prodi, null, guild.id, guild),
      explicitDb: dbCfg.prodiBriefings?.[target.prodi] ?? null,
    })),
  );

  const classOverrides = Object.entries(dbCfg.classBriefings ?? {}).map(([key, channelId]) => ({
    label: key.replace(":", " Kelas "),
    id: channelId,
  }));

  return { slots, prodiSlots, classOverrides };
}

export async function fetchGuildChannelSafe(guild: Guild, channelId: string | null): Promise<TextBasedChannel | null> {
  if (!channelId) return null;
  const ch = guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
  return ch && ch.isTextBased() ? ch : null;
}
