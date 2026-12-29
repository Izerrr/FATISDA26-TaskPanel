import { ActivityType } from "discord.js";
import { prisma, isDbUnreachableError } from "./prisma.js";

export type PresenceOverrideType = "Playing" | "Watching" | "Listening" | "Competing";

export interface BotControlConfig {
  holidayMode: {
    enabled: boolean;
    reason: string;
    startDate: string | null; // YYYY-MM-DD
    endDate: string | null;   // YYYY-MM-DD
    dates: string[];          // YYYY-MM-DD[]
    pauseDeadlinesDuringHoliday: boolean;
  };
  notifiers: {
    morningBriefing: {
      enabled: boolean;
      timeWib: string;       // HH:mm (default "07:00")
      activeDays: number[];  // ISO 1=Mon .. 7=Sun
    };
    nextClassAlert: boolean;
    nextExamAlert: boolean;
    deadlineH24: boolean;
    deadlineH6: boolean;
  };
  enabledTargets: string[];  // e.g. ["INFORMATIKA:A", "SAINS_DATA:A", ...]
  features: {
    welcomeMessage: boolean;
    greetingAutoReply: boolean;
  };
  presence: {
    overrideText: string | null;
    overrideType: PresenceOverrideType;
  };
}

export const BOT_CONTROL_CONFIG_KEY = "bot_control_config";
export const BOT_HEARTBEAT_KEY = "bot_heartbeat";

export const ALL_DEFAULT_TARGETS = [
  "INFORMATIKA:A",
  "INFORMATIKA:B",
  "INFORMATIKA:C",
  "INFORMATIKA:D",
  "SAINS_DATA:A",
  "SAINS_DATA:B",
  "INFORMATIKA_PSDKU_KEBUMEN:A",
];

export const DEFAULT_BOT_CONTROL_CONFIG: BotControlConfig = {
  holidayMode: {
    enabled: false,
    reason: "Libur Semester / Tanggal Merah",
    startDate: null,
    endDate: null,
    dates: [],
    pauseDeadlinesDuringHoliday: false,
  },
  notifiers: {
    morningBriefing: {
      enabled: true,
      timeWib: "07:00",
      activeDays: [1, 2, 3, 4, 5, 6],
    },
    nextClassAlert: true,
    nextExamAlert: true,
    deadlineH24: true,
    deadlineH6: true,
  },
  enabledTargets: [...ALL_DEFAULT_TARGETS],
  features: {
    welcomeMessage: true,
    greetingAutoReply: true,
  },
  presence: {
    overrideText: null,
    overrideType: "Watching",
  },
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function mergeBotControlConfig(raw: unknown): BotControlConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_BOT_CONTROL_CONFIG;
  const obj = raw as Record<string, unknown>;
  const hm = (obj.holidayMode && typeof obj.holidayMode === "object" ? obj.holidayMode : {}) as Record<string, unknown>;
  const nf = (obj.notifiers && typeof obj.notifiers === "object" ? obj.notifiers : {}) as Record<string, unknown>;
  const mb = (nf.morningBriefing && typeof nf.morningBriefing === "object" ? nf.morningBriefing : {}) as Record<string, unknown>;
  const ft = (obj.features && typeof obj.features === "object" ? obj.features : {}) as Record<string, unknown>;
  const pr = (obj.presence && typeof obj.presence === "object" ? obj.presence : {}) as Record<string, unknown>;

  const startDate = typeof hm.startDate === "string" && DATE_RE.test(hm.startDate) ? hm.startDate : null;
  const endDate = typeof hm.endDate === "string" && DATE_RE.test(hm.endDate) ? hm.endDate : null;
  const dates = Array.isArray(hm.dates)
    ? hm.dates.filter((d): d is string => typeof d === "string" && DATE_RE.test(d)).slice(0, 100)
    : [];

  const timeWib = typeof mb.timeWib === "string" && TIME_RE.test(mb.timeWib) ? mb.timeWib : "07:00";
  const activeDays = Array.isArray(mb.activeDays)
    ? mb.activeDays.filter((d): d is number => typeof d === "number" && Number.isInteger(d) && d >= 1 && d <= 7)
    : DEFAULT_BOT_CONTROL_CONFIG.notifiers.morningBriefing.activeDays;

  const enabledTargets = Array.isArray(obj.enabledTargets)
    ? obj.enabledTargets.filter((t): t is string => typeof t === "string" && t.includes(":"))
    : [...ALL_DEFAULT_TARGETS];

  const validTypes: PresenceOverrideType[] = ["Playing", "Watching", "Listening", "Competing"];
  const overrideType =
    typeof pr.overrideType === "string" && validTypes.includes(pr.overrideType as PresenceOverrideType)
      ? (pr.overrideType as PresenceOverrideType)
      : "Watching";
  const overrideText =
    typeof pr.overrideText === "string" && pr.overrideText.trim()
      ? pr.overrideText.trim().slice(0, 100)
      : null;

  return {
    holidayMode: {
      enabled: Boolean(hm.enabled),
      reason: typeof hm.reason === "string" && hm.reason.trim() ? hm.reason.trim().slice(0, 120) : DEFAULT_BOT_CONTROL_CONFIG.holidayMode.reason,
      startDate,
      endDate,
      dates,
      pauseDeadlinesDuringHoliday: Boolean(hm.pauseDeadlinesDuringHoliday),
    },
    notifiers: {
      morningBriefing: {
        enabled: typeof mb.enabled === "boolean" ? mb.enabled : true,
        timeWib,
        activeDays: activeDays.length > 0 ? activeDays : [1, 2, 3, 4, 5],
      },
      nextClassAlert: typeof nf.nextClassAlert === "boolean" ? nf.nextClassAlert : true,
      nextExamAlert: typeof nf.nextExamAlert === "boolean" ? nf.nextExamAlert : true,
      deadlineH24: typeof nf.deadlineH24 === "boolean" ? nf.deadlineH24 : true,
      deadlineH6: typeof nf.deadlineH6 === "boolean" ? nf.deadlineH6 : true,
    },
    enabledTargets,
    features: {
      welcomeMessage: typeof ft.welcomeMessage === "boolean" ? ft.welcomeMessage : true,
      greetingAutoReply: typeof ft.greetingAutoReply === "boolean" ? ft.greetingAutoReply : true,
    },
    presence: {
      overrideText,
      overrideType,
    },
  };
}

let cachedConfig: BotControlConfig = DEFAULT_BOT_CONTROL_CONFIG;
let cachedAt = 0;
const CACHE_TTL_MS = 60_000;

export async function getBotControlConfig(forceRefresh = false): Promise<BotControlConfig> {
  const now = Date.now();
  if (!forceRefresh && cachedAt > 0 && now - cachedAt < CACHE_TTL_MS) {
    return cachedConfig;
  }

  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: BOT_CONTROL_CONFIG_KEY },
    });
    if (row?.value) {
      cachedConfig = mergeBotControlConfig(JSON.parse(row.value));
    } else {
      cachedConfig = DEFAULT_BOT_CONTROL_CONFIG;
    }
    cachedAt = now;
  } catch (err) {
    if (!isDbUnreachableError(err)) {
      console.warn("[controlConfig] Gagal membaca bot_control_config:", err);
    }
    cachedAt = now;
  }
  return cachedConfig;
}

export function isHolidayOnDate(cfg: BotControlConfig, wibDateStr: string): boolean {
  if (cfg.holidayMode.enabled) return true;
  if (cfg.holidayMode.dates.includes(wibDateStr)) return true;
  const { startDate, endDate } = cfg.holidayMode;
  if (startDate && endDate && wibDateStr >= startDate && wibDateStr <= endDate) {
    return true;
  }
  return false;
}

export function isTargetEnabled(cfg: BotControlConfig, prodi: string, kelas: string): boolean {
  return cfg.enabledTargets.includes(`${prodi}:${kelas}`);
}

export function toDiscordActivityType(type: PresenceOverrideType): ActivityType {
  switch (type) {
    case "Playing":
      return ActivityType.Playing;
    case "Listening":
      return ActivityType.Listening;
    case "Competing":
      return ActivityType.Competing;
    default:
      return ActivityType.Watching;
  }
}

export function timeWibToCron(timeWib: string): string {
  const m = timeWib.match(TIME_RE);
  if (!m) return "0 7 * * *";
  return `${parseInt(m[2], 10)} ${parseInt(m[1], 10)} * * *`;
}

export async function writeBotHeartbeat(payload: {
  pingMs: number;
  uptimeSec: number;
  version: string;
  guilds: number;
}): Promise<void> {
  try {
    await prisma.systemSetting.upsert({
      where: { key: BOT_HEARTBEAT_KEY },
      create: {
        key: BOT_HEARTBEAT_KEY,
        value: JSON.stringify({ ...payload, onlineAt: new Date().toISOString() }),
        description: "Heartbeat status live bot Discord untuk Web Admin",
      },
      update: {
        value: JSON.stringify({ ...payload, onlineAt: new Date().toISOString() }),
      },
    });
  } catch (err) {
    if (!isDbUnreachableError(err)) {
      console.warn("[controlConfig] Gagal menulis bot_heartbeat:", err);
    }
  }
}
