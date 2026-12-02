import * as legacyDb from "../handlers/jsonStore.js";
import { prisma } from "./prisma.js";

export interface Warning {
  reason: string;
  by: string;
  date: string;
}

export function warningsKey(guildId: string, userId: string): string {
  return `bot_warn:${guildId}:${userId}`;
}

function legacyKey(guildId: string, userId: string): string {
  return `warnings_${guildId}_${userId}`;
}

/** Reads moderation warnings from PostgreSQL SystemSetting, migrating any legacy jsonStore warnings automatically. */
export async function getWarnings(guildId: string, userId: string): Promise<Warning[]> {
  const key = warningsKey(guildId, userId);
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key } });
    if (row?.value) {
      const parsed = JSON.parse(row.value) as Warning[];
      if (Array.isArray(parsed)) return parsed;
    }

    const legacy = legacyDb.get<Warning[]>(legacyKey(guildId, userId));
    if (Array.isArray(legacy) && legacy.length > 0) {
      await prisma.systemSetting.upsert({
        where: { key },
        create: { key, value: JSON.stringify(legacy), description: "Discord Moderation Warnings" },
        update: { value: JSON.stringify(legacy) },
      });
      legacyDb.deleteKey(legacyKey(guildId, userId));
      return legacy;
    }
    return [];
  } catch (err) {
    console.warn("[warnings] Fallback ke jsonStore:", err);
    return legacyDb.get<Warning[]>(legacyKey(guildId, userId)) ?? [];
  }
}

/** Appends a warning record in PostgreSQL SystemSetting and returns the updated list. */
export async function addWarning(guildId: string, userId: string, warning: Warning): Promise<Warning[]> {
  const key = warningsKey(guildId, userId);
  const warnings = await getWarnings(guildId, userId);
  warnings.push(warning);

  await prisma.systemSetting.upsert({
    where: { key },
    create: {
      key,
      value: JSON.stringify(warnings),
      description: `Warnings Discord user ${userId} di guild ${guildId}`,
    },
    update: {
      value: JSON.stringify(warnings),
    },
  });

  return warnings;
}

/** Deletes all warnings for a user in a guild from PostgreSQL SystemSetting. */
export async function clearWarnings(guildId: string, userId: string): Promise<boolean> {
  const key = warningsKey(guildId, userId);
  legacyDb.deleteKey(legacyKey(guildId, userId));
  const res = await prisma.systemSetting.deleteMany({ where: { key } });
  return res.count > 0;
}
