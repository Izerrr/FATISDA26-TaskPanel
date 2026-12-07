import { getVoiceConnection } from "@discordjs/voice";
import { GuildMember, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { reply } from "../../lib/context.js";
import { cleanupGuildMusic } from "../../handlers/musicQueue.js";

const command: Command = {
  name: "leave",
  category: "music",
  description: "Mengeluarkan bot musik dari voice channel",
  data: new SlashCommandBuilder().setName("leave").setDescription("Mengeluarkan bot musik dari voice channel"),

  async run(_client, context) {
    const guild = context.guild;
    const member = context.member as GuildMember | null;
    if (!guild || !member) return;

    const botVoiceId = guild.members.me?.voice.channelId;
    const canOverride = member.permissions.has(PermissionFlagsBits.MoveMembers) || member.permissions.has(PermissionFlagsBits.ManageChannels);
    if (!canOverride && (!member.voice.channelId || (botVoiceId && member.voice.channelId !== botVoiceId))) {
      await reply(context, {
        content: "❌ Kamu harus berada di voice channel yang sama dengan bot untuk mengeluarkannya!",
        ephemeral: true,
      });
      return;
    }

    const connection = getVoiceConnection(guild.id);
    if (!connection) {
      await reply(context, { content: "❌ Bot tidak sedang tersambung ke voice channel mana pun.", ephemeral: true });
      return;
    }

    cleanupGuildMusic(guild.id);

    await reply(context, { content: "👋 Berhasil keluar dari voice channel dan mereset antrean musik." });
  },
};

export default command;
