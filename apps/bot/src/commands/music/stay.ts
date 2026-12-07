import { joinVoiceChannel } from "@discordjs/voice";
import { GuildMember, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, reply } from "../../lib/context.js";
import { resolveConfiguredChannelId } from "../../lib/channels.js";
import { requirePermissions } from "../../lib/moderation.js";

const command: Command = {
  name: "stay",
  category: "utility",
  description: "Membuat bot masuk dan standby di Voice Channel secara permanen (Admin)",
  data: new SlashCommandBuilder()
    .setName("stay")
    .setDescription("Membuat bot masuk dan standby di Voice Channel secara permanen (Admin)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async run(client, context) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageGuild))) return;
    const guild = context.guild;
    const member = context.member as GuildMember | null;
    if (!guild) return;

    await deferReply(context);

    const configuredId = await resolveConfiguredChannelId(guild, "stay_voice");
    const targetVoiceId = configuredId || member?.voice?.channelId || null;

    if (!targetVoiceId) {
      await reply(context, {
        content:
          "❌ Belum ada Voice Channel standby yang diatur.\n" +
          "Masuk ke voice channel dulu lalu ketik `/stay`, atau atur permanen lewat `/channel-setup set tipe:stay_voice`.",
        ephemeral: true,
      });
      return;
    }

    const voiceChannel = guild.channels.cache.get(targetVoiceId) ?? (await guild.channels.fetch(targetVoiceId).catch(() => null));
    if (!voiceChannel || !voiceChannel.isVoiceBased()) {
      await reply(context, {
        content: `❌ Channel ID \`${targetVoiceId}\` tidak ditemukan atau bukan Voice Channel.`,
        ephemeral: true,
      });
      return;
    }

    if (client.user && !voiceChannel.permissionsFor(client.user)?.has(PermissionFlagsBits.Connect)) {
      await reply(context, {
        content: "❌ Bot tidak memiliki izin Connect di Voice Channel tersebut.",
        ephemeral: true,
      });
      return;
    }

    try {
      joinVoiceChannel({
        channelId: voiceChannel.id,
        guildId: guild.id,
        adapterCreator: guild.voiceAdapterCreator,
        selfDeaf: true,
        selfMute: true,
      });

      await reply(context, {
        content: `🔊 **Bot Stay Mode:** Berhasil masuk dan standby di **${voiceChannel.name}**.`,
      });
    } catch (error) {
      console.error(error);
      await reply(context, {
        content: "❌ Gagal memasuki Voice Channel. Pastikan bot punya izin Connect!",
        ephemeral: true,
      });
    }
  },
};

export default command;
