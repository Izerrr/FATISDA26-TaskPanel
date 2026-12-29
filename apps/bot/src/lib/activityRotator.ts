import { ActivityType, Client } from "discord.js";
import { APP_URL } from "./constants.js";
import { getBotControlConfig, isHolidayOnDate, toDiscordActivityType } from "./controlConfig.js";

export interface ActivityItem {
  name: string;
  type: ActivityType;
}

export const ACTIVITIES: ActivityItem[] = [
  {
    name: APP_URL.replace(/^https?:\/\//, ""),
    type: ActivityType.Watching,
  },
  {
    name: "Hello there! 👋 | /help",
    type: ActivityType.Playing,
  },
  {
    name: "Jadwal & Tugas FTSDUAENAM",
    type: ActivityType.Watching,
  },
  {
    name: "Diskusi Mahasiswa FTSDUAENAM",
    type: ActivityType.Listening,
  },
  {
    name: "TaskPanel v4.2 Web App",
    type: ActivityType.Playing,
  },
  {
    name: "IPK 4.0 FTSDUAENAM UNS 🎓",
    type: ActivityType.Competing,
  },
  {
    name: "/jadwal & /tugas",
    type: ActivityType.Listening,
  },
];

let rotatorIntervalId: NodeJS.Timeout | null = null;

export function startActivityRotator(client: Client, intervalMs = 20000) {
  if (rotatorIntervalId) return rotatorIntervalId;
  let currentIndex = 0;

  const updatePresence = async () => {
    if (!client.user) return;
    try {
      const cfg = await getBotControlConfig();
      const wibDateStr = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
      if (cfg.presence.overrideText) {
        client.user.setActivity(cfg.presence.overrideText, {
          type: toDiscordActivityType(cfg.presence.overrideType),
        });
        return;
      }
      if (isHolidayOnDate(cfg, wibDateStr)) {
        client.user.setActivity(`🏖️ ${cfg.holidayMode.reason}`.slice(0, 100), {
          type: ActivityType.Playing,
        });
        return;
      }
      const item = ACTIVITIES[currentIndex];
      client.user.setActivity(item.name, { type: item.type });
      console.log(`[Presence] Set activity: ${ActivityType[item.type]} "${item.name}"`);
    } catch (err) {
      console.error("[Activity Rotator Error]", err);
    }
    currentIndex = (currentIndex + 1) % ACTIVITIES.length;
  };

  // Set initial activity immediately
  void updatePresence();

  // Rotate periodically
  rotatorIntervalId = setInterval(() => void updatePresence(), intervalMs);

  return rotatorIntervalId;
}
