export type PresenceOverrideType = "Playing" | "Watching" | "Listening" | "Competing";

export interface BotControlConfig {
  holidayMode: {
    enabled: boolean;
    reason: string;
    startDate: string | null;
    endDate: string | null;
    dates: string[];
    pauseDeadlinesDuringHoliday: boolean;
  };
  notifiers: {
    morningBriefing: {
      enabled: boolean;
      timeWib: string;
      activeDays: number[];
    };
    nextClassAlert: boolean;
    nextExamAlert: boolean;
    deadlineH24: boolean;
    deadlineH6: boolean;
  };
  enabledTargets: string[];
  features: {
    welcomeMessage: boolean;
    greetingAutoReply: boolean;
  };
  presence: {
    overrideText: string | null;
    overrideType: PresenceOverrideType;
  };
}

export interface BotHeartbeat {
  onlineAt: string;
  pingMs: number;
  uptimeSec: number;
  version: string;
  guilds: number;
}

export const BOT_CONTROL_CONFIG_KEY = "bot_control_config";
export const BOT_HEARTBEAT_KEY = "bot_heartbeat";

export const BOT_TARGET_OPTIONS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "INFORMATIKA:A", label: "IF A" },
  { key: "INFORMATIKA:B", label: "IF B" },
  { key: "INFORMATIKA:C", label: "IF C" },
  { key: "INFORMATIKA:D", label: "IF D" },
  { key: "SAINS_DATA:A", label: "SD A" },
  { key: "SAINS_DATA:B", label: "SD B" },
  { key: "INFORMATIKA_PSDKU_KEBUMEN:A", label: "PSDKU A" },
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
  enabledTargets: BOT_TARGET_OPTIONS.map((t) => t.key),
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
const VALID_PRESENCE_TYPES: PresenceOverrideType[] = ["Playing", "Watching", "Listening", "Competing"];
const ALLOWED_TARGETS = new Set(BOT_TARGET_OPTIONS.map((t) => t.key));

export function sanitizeBotControlConfig(raw: unknown): BotControlConfig {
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
    ? Array.from(new Set(hm.dates.filter((d): d is string => typeof d === "string" && DATE_RE.test(d)))).sort().slice(0, 100)
    : [];

  const timeWib = typeof mb.timeWib === "string" && TIME_RE.test(mb.timeWib) ? mb.timeWib : "07:00";
  const activeDays = Array.isArray(mb.activeDays)
    ? Array.from(new Set(mb.activeDays.filter((d): d is number => typeof d === "number" && Number.isInteger(d) && d >= 1 && d <= 7))).sort((a, b) => a - b)
    : DEFAULT_BOT_CONTROL_CONFIG.notifiers.morningBriefing.activeDays;

  const enabledTargets = Array.isArray(obj.enabledTargets)
    ? Array.from(new Set(obj.enabledTargets.filter((t): t is string => typeof t === "string" && ALLOWED_TARGETS.has(t))))
    : BOT_TARGET_OPTIONS.map((t) => t.key);

  const overrideType =
    typeof pr.overrideType === "string" && VALID_PRESENCE_TYPES.includes(pr.overrideType as PresenceOverrideType)
      ? (pr.overrideType as PresenceOverrideType)
      : "Watching";
  const overrideText =
    typeof pr.overrideText === "string" && pr.overrideText.trim()
      ? pr.overrideText.trim().slice(0, 100)
      : null;

  return {
    holidayMode: {
      enabled: Boolean(hm.enabled),
      reason:
        typeof hm.reason === "string" && hm.reason.trim()
          ? hm.reason.trim().slice(0, 120)
          : DEFAULT_BOT_CONTROL_CONFIG.holidayMode.reason,
      startDate,
      endDate,
      dates,
      pauseDeadlinesDuringHoliday: Boolean(hm.pauseDeadlinesDuringHoliday),
    },
    notifiers: {
      morningBriefing: {
        enabled: typeof mb.enabled === "boolean" ? mb.enabled : true,
        timeWib,
        activeDays,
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
