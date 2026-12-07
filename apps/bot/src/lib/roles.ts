import { Guild } from "discord.js";
import { Kelas, Prodi, TaskPanelRole } from "../types.js";
import { prisma } from "./prisma.js";

export type GuildRoleSlot =
  | "admin"
  | "ketuaAngkatan"
  | "pjKelas"
  | "pjMatkul"
  | "informatika"
  | "sainsData"
  | "psdkuKebumen";

export interface GuildRolesConfig {
  admin?: string;
  ketuaAngkatan?: string;
  pjKelas?: string;
  pjMatkul?: string;
  informatika?: string;
  sainsData?: string;
  psdkuKebumen?: string;
  kelas?: Partial<Record<Kelas, string>>;
  /** Role spesifik per Prodi+Kelas, mis. INFORMATIKA_A, SAINS_DATA_B, INFORMATIKA_PSDKU_KEBUMEN_A */
  prodiKelas?: Record<string, string>;
}

export interface EffectiveRolesConfig {
  admin: string | null;
  ketuaAngkatan: string | null;
  pjKelas: string | null;
  pjMatkul: string | null;
  informatika: string | null;
  sainsData: string | null;
  psdkuKebumen: string | null;
  kelas: Record<Kelas, string | null>;
  prodiKelas: Record<string, string | null>;
}

export const MENTION_CLASS_TARGETS: ReadonlyArray<{ prodi: Prodi; kelas: Kelas; label: string }> = [
  { prodi: "INFORMATIKA", kelas: "A", label: "Informatika A" },
  { prodi: "INFORMATIKA", kelas: "B", label: "Informatika B" },
  { prodi: "INFORMATIKA", kelas: "C", label: "Informatika C" },
  { prodi: "INFORMATIKA", kelas: "D", label: "Informatika D" },
  { prodi: "SAINS_DATA", kelas: "A", label: "Sains Data A" },
  { prodi: "SAINS_DATA", kelas: "B", label: "Sains Data B" },
  { prodi: "INFORMATIKA_PSDKU_KEBUMEN", kelas: "A", label: "PSDKU Kebumen A" },
];

function configKey(guildId: string): string {
  return `bot_roles:${guildId}`;
}

export function getAuthorizedGuildIds(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = [env.DISCORD_GUILD_ID, ...(env.DISCORD_ALLOWED_GUILD_IDS?.split(",") ?? [])];
  return Array.from(new Set(raw.map((id) => id?.trim()).filter((id): id is string => Boolean(id))));
}

export function isAuthorizedGuild(guildId?: string | null, env: NodeJS.ProcessEnv = process.env): boolean {
  if (!guildId) return false;
  const allowed = getAuthorizedGuildIds(env);
  if (allowed.length === 0) return false;
  return allowed.includes(guildId);
}

function readEnvValue(env: NodeJS.ProcessEnv, ...keys: string[]): string | null {
  for (const key of keys) {
    const val = env[key]?.trim();
    if (val) return val;
  }
  return null;
}

export function resolveEffectiveRolesConfig(
  dbCfg: GuildRolesConfig = {},
  env: NodeJS.ProcessEnv = process.env,
): EffectiveRolesConfig {
  const prodiKelas: Record<string, string | null> = {};
  for (const t of MENTION_CLASS_TARGETS) {
    const key = `${t.prodi}_${t.kelas}`;
    const envAliases =
      t.prodi === "INFORMATIKA_PSDKU_KEBUMEN"
        ? [`DISCORD_ROLE_${t.prodi}_${t.kelas}`, `DISCORD_ROLE_PSDKU_${t.kelas}`, `DISCORD_ROLE_PSDKU_KEBUMEN_${t.kelas}`]
        : [`DISCORD_ROLE_${t.prodi}_${t.kelas}`];
    prodiKelas[key] = dbCfg.prodiKelas?.[key]?.trim() || readEnvValue(env, ...envAliases);
  }

  for (const [k, v] of Object.entries(dbCfg.prodiKelas ?? {})) {
    if (v?.trim() && !prodiKelas[k]) {
      prodiKelas[k] = v.trim();
    }
  }

  return {
    admin: dbCfg.admin?.trim() || readEnvValue(env, "DISCORD_ROLE_ADMIN"),
    ketuaAngkatan: dbCfg.ketuaAngkatan?.trim() || readEnvValue(env, "DISCORD_ROLE_KETUA_ANGKATAN"),
    pjKelas: dbCfg.pjKelas?.trim() || readEnvValue(env, "DISCORD_ROLE_PJ_KELAS"),
    pjMatkul: dbCfg.pjMatkul?.trim() || readEnvValue(env, "DISCORD_ROLE_PJ_MATKUL"),
    informatika:
      dbCfg.informatika?.trim() ||
      readEnvValue(env, "DISCORD_ROLE_INFORMATIKA", "DISCORD_ROLE_INFOR", "DISCORD_ROLE_IF"),
    sainsData:
      dbCfg.sainsData?.trim() ||
      readEnvValue(env, "DISCORD_ROLE_SAINS_DATA", "DISCORD_ROLE_SAINSDATA", "DISCORD_ROLE_SD"),
    psdkuKebumen:
      dbCfg.psdkuKebumen?.trim() ||
      readEnvValue(env, "DISCORD_ROLE_INFORMATIKA_PSDKU_KEBUMEN", "DISCORD_ROLE_PSDKU_KEBUMEN", "DISCORD_ROLE_PSDKU"),
    kelas: {
      A: dbCfg.kelas?.A?.trim() || readEnvValue(env, "DISCORD_ROLE_KELAS_A", "DISCORD_ROLE_A"),
      B: dbCfg.kelas?.B?.trim() || readEnvValue(env, "DISCORD_ROLE_KELAS_B", "DISCORD_ROLE_B"),
      C: dbCfg.kelas?.C?.trim() || readEnvValue(env, "DISCORD_ROLE_KELAS_C", "DISCORD_ROLE_C"),
      D: dbCfg.kelas?.D?.trim() || readEnvValue(env, "DISCORD_ROLE_KELAS_D", "DISCORD_ROLE_D"),
      E: dbCfg.kelas?.E?.trim() || readEnvValue(env, "DISCORD_ROLE_KELAS_E", "DISCORD_ROLE_E"),
    },
    prodiKelas,
  };
}

export async function getGuildRolesConfig(guildId: string): Promise<GuildRolesConfig> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: configKey(guildId) } });
    if (row?.value) {
      const parsed = JSON.parse(row.value) as GuildRolesConfig;
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    // Fallback empty
  }
  return {};
}

export async function getEffectiveGuildRoles(guildId?: string | null): Promise<EffectiveRolesConfig> {
  const gid = guildId || process.env.DISCORD_GUILD_ID;
  const dbCfg = gid ? await getGuildRolesConfig(gid) : {};
  return resolveEffectiveRolesConfig(dbCfg, process.env);
}

export async function updateGuildRoleSlot(
  guildId: string,
  slot: GuildRoleSlot | `kelas:${Kelas}` | `prodiKelas:${Prodi}:${Kelas}`,
  roleId: string | null,
  updatedById?: string,
): Promise<GuildRolesConfig> {
  const current = await getGuildRolesConfig(guildId);

  if (slot.startsWith("kelas:")) {
    const kelasKey = slot.slice("kelas:".length) as Kelas;
    const nextKelas: Partial<Record<Kelas, string>> = { ...(current.kelas ?? {}) };
    if (roleId) nextKelas[kelasKey] = roleId;
    else delete nextKelas[kelasKey];
    current.kelas = nextKelas;
  } else if (slot.startsWith("prodiKelas:")) {
    const [, prodi, kelas] = slot.split(":");
    const mapKey = `${prodi}_${kelas}`;
    const nextProdiKelas: Record<string, string> = { ...(current.prodiKelas ?? {}) };
    if (roleId) nextProdiKelas[mapKey] = roleId;
    else delete nextProdiKelas[mapKey];
    current.prodiKelas = nextProdiKelas;
  } else {
    const directKey = slot as GuildRoleSlot;
    if (roleId) current[directKey] = roleId;
    else delete current[directKey];
  }

  await prisma.systemSetting.upsert({
    where: { key: configKey(guildId) },
    create: {
      key: configKey(guildId),
      value: JSON.stringify(current),
      description: `Konfigurasi role ID bot untuk guild ${guildId}`,
      updatedById: updatedById ?? null,
    },
    update: {
      value: JSON.stringify(current),
      updatedById: updatedById ?? null,
    },
  });

  return current;
}

export async function clearProdiKelasOverrides(
  guildId: string,
  updatedById?: string,
): Promise<GuildRolesConfig> {
  const current = await getGuildRolesConfig(guildId);
  delete current.prodiKelas;

  await prisma.systemSetting.upsert({
    where: { key: configKey(guildId) },
    create: {
      key: configKey(guildId),
      value: JSON.stringify(current),
      description: `Konfigurasi role ID bot untuk guild ${guildId}`,
      updatedById: updatedById ?? null,
    },
    update: {
      value: JSON.stringify(current),
      updatedById: updatedById ?? null,
    },
  });

  return current;
}

export function hasEffectiveRoleMappings(cfg: EffectiveRolesConfig): boolean {
  return Boolean(cfg.admin || cfg.ketuaAngkatan || cfg.pjKelas || cfg.pjMatkul);
}

export function mapDiscordMemberRoles(
  discordRoles: string[],
  isGuildOwner: boolean,
  cfg: EffectiveRolesConfig,
): TaskPanelRole[] {
  const roles: TaskPanelRole[] = [];
  if (isGuildOwner) roles.push("OWNER");
  if (cfg.admin && discordRoles.includes(cfg.admin)) roles.push("ADMIN");
  if (cfg.ketuaAngkatan && discordRoles.includes(cfg.ketuaAngkatan)) roles.push("KETUA_ANGKATAN");
  if (cfg.pjKelas && discordRoles.includes(cfg.pjKelas)) roles.push("PJ_KELAS");
  if (cfg.pjMatkul && discordRoles.includes(cfg.pjMatkul)) roles.push("PJ_MATKUL");
  if (roles.length === 0) roles.push("STUDENT");
  return roles;
}

export function mapDiscordMemberProdi(discordRoles: string[], cfg: EffectiveRolesConfig): Prodi | null {
  if (cfg.psdkuKebumen && discordRoles.includes(cfg.psdkuKebumen)) {
    return "INFORMATIKA_PSDKU_KEBUMEN";
  }
  if (cfg.informatika && discordRoles.includes(cfg.informatika)) {
    return "INFORMATIKA";
  }
  if (cfg.sainsData && discordRoles.includes(cfg.sainsData)) {
    return "SAINS_DATA";
  }

  // Fallback only for truly dedicated prodi+class roles (never shared universal Kelas A..E roles)
  const universalKelasIds = new Set(Object.values(cfg.kelas).filter((id): id is string => Boolean(id)));
  const inferred = new Set<Prodi>();
  for (const [key, roleId] of Object.entries(cfg.prodiKelas)) {
    if (!roleId || universalKelasIds.has(roleId) || !discordRoles.includes(roleId)) continue;
    if (key.startsWith("INFORMATIKA_PSDKU_KEBUMEN_")) inferred.add("INFORMATIKA_PSDKU_KEBUMEN");
    else if (key.startsWith("INFORMATIKA_")) inferred.add("INFORMATIKA");
    else if (key.startsWith("SAINS_DATA_")) inferred.add("SAINS_DATA");
  }
  if (inferred.size === 1) {
    return Array.from(inferred)[0];
  }

  return null;
}

export function mapDiscordMemberKelas(discordRoles: string[], cfg: EffectiveRolesConfig): Kelas | null {
  const ordered: Kelas[] = ["A", "B", "C", "D", "E"];
  for (const kelas of ordered) {
    const prodiSpecificIds = [
      cfg.prodiKelas[`INFORMATIKA_${kelas}`],
      cfg.prodiKelas[`SAINS_DATA_${kelas}`],
      cfg.prodiKelas[`INFORMATIKA_PSDKU_KEBUMEN_${kelas}`],
    ].filter((id): id is string => Boolean(id));

    for (const roleId of prodiSpecificIds) {
      if (discordRoles.includes(roleId)) return kelas;
    }

    const sharedKelasId = cfg.kelas[kelas];
    if (sharedKelasId && discordRoles.includes(sharedKelasId)) {
      return kelas;
    }
  }
  return null;
}

/**
 * Resolves the Discord Role ID to mention when notifier posts inside a Prodi channel.
 * Priority: Prodi+Kelas role (`prodiKelas`) -> shared Kelas role (`kelas[kelas]`) -> optional guild name match.
 */
export function resolveMentionRoleFromConfig(
  cfg: EffectiveRolesConfig,
  prodi?: string | null,
  kelas?: string | null,
): string | null {
  if (prodi && kelas) {
    const specific = cfg.prodiKelas[`${prodi}_${kelas}`];
    if (specific) return specific;
  }
  if (kelas && (kelas as Kelas) in cfg.kelas) {
    const byKelas = cfg.kelas[kelas as Kelas];
    if (byKelas) return byKelas;
  }
  return null;
}

export async function resolveMentionRoleId(
  prodi?: string | null,
  kelas?: string | null,
  guildIdOverride?: string | null,
  guild?: Guild | null,
): Promise<string | null> {
  const cfg = await getEffectiveGuildRoles(guild?.id || guildIdOverride);
  const direct = resolveMentionRoleFromConfig(cfg, prodi, kelas);
  if (direct) return direct;

  // Safe auto-hint ONLY for class mention roles when DB & env have none configured
  if (guild && prodi && kelas) {
    const prodiTag =
      prodi === "INFORMATIKA"
        ? "(if|infor|informatika)"
        : prodi === "SAINS_DATA"
          ? "(sd|sadat|sains[-_\\s]?data)"
          : "(psdku|kebumen)";
    const combinedRegex = new RegExp(`^${prodiTag}[-_\\s]*(kelas[-_\\s]*)?${kelas}$`, "i");
    const exactCombined = guild.roles.cache.find((r) => combinedRegex.test(r.name));
    if (exactCombined) return exactCombined.id;

    const genericKelas = guild.roles.cache.find((r) => new RegExp(`^kelas[-_\\s]*${kelas}$`, "i").test(r.name));
    if (genericKelas) return genericKelas.id;
  }

  return null;
}

export async function resolveAllRoleAudit(guild: Guild) {
  const dbCfg = await getGuildRolesConfig(guild.id);
  const effective = resolveEffectiveRolesConfig(dbCfg, process.env);

  const permissionRoles = [
    { key: "admin", label: "Admin", id: effective.admin, fromDb: Boolean(dbCfg.admin) },
    { key: "ketuaAngkatan", label: "Ketua Angkatan", id: effective.ketuaAngkatan, fromDb: Boolean(dbCfg.ketuaAngkatan) },
    { key: "pjKelas", label: "PJ Kelas", id: effective.pjKelas, fromDb: Boolean(dbCfg.pjKelas) },
    { key: "pjMatkul", label: "PJ Matkul", id: effective.pjMatkul, fromDb: Boolean(dbCfg.pjMatkul) },
  ];

  const prodiRoles = [
    { key: "informatika", label: "Prodi Informatika", id: effective.informatika, fromDb: Boolean(dbCfg.informatika) },
    { key: "sainsData", label: "Prodi Sains Data", id: effective.sainsData, fromDb: Boolean(dbCfg.sainsData) },
    { key: "psdkuKebumen", label: "Prodi PSDKU Kebumen", id: effective.psdkuKebumen, fromDb: Boolean(dbCfg.psdkuKebumen) },
  ];

  const kelasRoles = (["A", "B", "C", "D", "E"] as Kelas[]).map((k) => ({
    key: `KELAS_${k}`,
    label: `Kelas ${k}`,
    id: effective.kelas[k],
    fromDb: Boolean(dbCfg.kelas?.[k]),
    optional: k === "E",
  }));

  const explicitOverrides = MENTION_CLASS_TARGETS.map((t) => {
    const key = `${t.prodi}_${t.kelas}`;
    const specificId = effective.prodiKelas[key];
    if (!specificId) return null;
    return {
      key,
      label: t.label,
      id: specificId,
      fromDb: Boolean(dbCfg.prodiKelas?.[key]),
    };
  }).filter((item): item is { key: string; label: string; id: string; fromDb: boolean } => item !== null);

  return { permissionRoles, prodiRoles, kelasRoles, explicitOverrides, effective };
}
