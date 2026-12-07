import { GuildMember, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { reply } from "../../lib/context.js";
import queue, { killGuildAudioProcess } from "../../handlers/musicQueue.js";

const command: Command = {
  name: "skip",
  category: "music",
  description: "Melewati (skip) lagu musik yang sedang diputar",
  data: new SlashCommandBuilder().setName("skip").setDescription("Melewati (skip) lagu musik yang sedang diputar"),

  async run(_client, context) {
    const guild = context.guild;
    const member = context.member as GuildMember | null;
    if (!guild || !member) return;

    const botVoiceId = guild.members.me?.voice.channelId;
    const canOverride = member.permissions.has(PermissionFlagsBits.MoveMembers) || member.permissions.has(PermissionFlagsBits.ManageChannels);
    if (!canOverride && (!member.voice.channelId || (botVoiceId && member.voice.channelId !== botVoiceId))) {
      await reply(context, { content: "❌ Kamu harus berada di voice channel yang sama dengan bot untuk melewati lagu!", ephemeral: true });
      return;
    }

    const serverQueue = queue.get(guild.id);
    if (!serverQueue) {
      await reply(context, { content: "❌ Tidak ada lagu yang sedang diputar saat ini.", ephemeral: true });
      return;
    }

    const remaining = Math.max(0, (serverQueue.songs?.length ?? 1) - 1);
    killGuildAudioProcess(serverQueue);
    serverQueue.player.stop();

    await reply(context, {
      content: remaining > 0 ? `⏭️ Lagu dilewati! Memutar lagu berikutnya (${remaining} tersisa di antrean).` : "⏭️ Lagu dilewati dan antrean selesai.",
    });
  },
};

export default command;
