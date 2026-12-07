import { ActivityType, Client } from "discord.js";
import { APP_URL } from "./constants.js";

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
    name: "TaskPanel v4.0 Web App",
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

  const updatePresence = () => {
    if (!client.user) return;
    const item = ACTIVITIES[currentIndex];
    try {
      client.user.setActivity(item.name, { type: item.type });
      console.log(`[Presence] Set activity: ${ActivityType[item.type]} "${item.name}"`);
    } catch (err) {
      console.error("[Activity Rotator Error]", err);
    }
    currentIndex = (currentIndex + 1) % ACTIVITIES.length;
  };

  // Set initial activity immediately
  updatePresence();

  // Rotate periodically
  rotatorIntervalId = setInterval(updatePresence, intervalMs);

  return rotatorIntervalId;
}
