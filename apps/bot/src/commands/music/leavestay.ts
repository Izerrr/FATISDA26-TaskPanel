import { getVoiceConnection } from "@discordjs/voice";
import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { reply } from "../../lib/context.js";
import { requirePermissions } from "../../lib/moderation.js";
import { cleanupGuildMusic } from "../../handlers/musicQueue.js";

const command: Command = {
  name: "leavestay",
  category: "utility",
  description: "Mengeluarkan bot dari Voice Channel tempat ia standby (Admin)",
  data: new SlashCommandBuilder()
    .setName("leavestay")
    .setDescription("Mengeluarkan bot dari Voice Channel tempat ia standby (Admin)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async run(_client, context) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageGuild))) return;
    const guild = context.guild;
    if (!guild) return;

    const connection = getVoiceConnection(guild.id);

    if (connection) {
      cleanupGuildMusic(guild.id);
      await reply(context, { content: "👋 **Bot Stay Mode:** Berhasil keluar dari Voice Channel." });
    } else {
      await reply(context, { content: "❌ Bot sedang tidak berada di Voice Channel mana pun.", ephemeral: true });
    }
  },
};

export default command;
