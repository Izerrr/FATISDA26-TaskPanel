import { ExtendedClient } from "../../types.js";
import { getAuthorizedGuildIds } from "../../lib/roles.js";
import { syncAllGuildMembers, syncGuildToDatabase } from "../../lib/sync.js";
import { startActivityRotator } from "../../lib/activityRotator.js";
import { startScheduler } from "../../lib/scheduler.js";

export const name = "clientReady";
export const once = true;

export const execute = async (client: ExtendedClient) => {
  console.log(`🤖 Bot online! Logged in as ${client.user?.tag}`);

  // Mulai rotasi status dan aktivitas bot
  startActivityRotator(client);

  // Mulai scheduler morning briefing dan deadline reminder
  startScheduler(client);

  try {
    const authorizedGuildIds = getAuthorizedGuildIds();
    for (const targetGuildId of authorizedGuildIds) {
      const guild =
        client.guilds.cache.get(targetGuildId) ??
        (await client.guilds.fetch(targetGuildId).catch(() => null));

      if (guild) {
        console.log(`🔄 Menyinkronkan database dengan server: ${guild.name}...`);
        await syncGuildToDatabase(guild);
        const syncedCount = await syncAllGuildMembers(guild);
        console.log(`✅ Sukses menyinkronkan ${syncedCount} anggota server ke database TaskPanel.`);
      }
    }
  } catch (error) {
    console.error("[Ready Sync Error]", error);
  }
};
