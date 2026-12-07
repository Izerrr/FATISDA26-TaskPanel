import { ChannelType, GuildMember, PermissionFlagsBits, SlashCommandBuilder, TextChannel } from "discord.js";
import { Command } from "../../types.js";
import { isSlash, reply, sendChannel } from "../../lib/context.js";
import { requirePermissions } from "../../lib/moderation.js";

const command: Command = {
  name: "say",
  category: "utility",
  description: "Bot kirim pesan",
  data: new SlashCommandBuilder()
    .setName("say")
    .setDescription("Membuat bot mengirimkan pesan teks")
    .addStringOption((option) => option.setName("message").setDescription("Isi pesan yang ingin dikirim").setMaxLength(1800).setRequired(true))
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("Target channel (kosongkan untuk channel saat ini)")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async run(client, context, args) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageMessages))) return;
    const guild = context.guild;
    const actor = context.member as GuildMember | null;
    if (!guild || !actor) return;

    // Hapus chat asli (Hanya berlaku untuk sistem Prefix)
    if (!isSlash(context)) {
      await context.delete().catch(() => {});
    }

    const targetChannel = (
      isSlash(context) ? context.options.getChannel("channel") : context.mentions.channels.first()
    ) as TextChannel | null;

    if (targetChannel) {
      if (targetChannel.guildId !== guild.id) {
        if (isSlash(context)) await reply(context, { content: "❌ Channel tujuan harus berada di server yang sama.", ephemeral: true });
        return;
      }
      if (!targetChannel.permissionsFor(actor)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
        if (isSlash(context)) await reply(context, { content: "❌ Kamu tidak punya izin mengirim pesan ke channel tersebut.", ephemeral: true });
        return;
      }
      if (client.user && !targetChannel.permissionsFor(client.user)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
        if (isSlash(context)) await reply(context, { content: "❌ Bot tidak punya izin mengirim pesan ke channel tersebut.", ephemeral: true });
        return;
      }

      const msg = (isSlash(context) ? context.options.getString("message") : args.slice(1).join(" "))?.trim().slice(0, 1800);
      if (!msg) {
        if (isSlash(context)) await reply(context, { content: "Pesan tidak boleh kosong!", ephemeral: true });
        return;
      }
      await targetChannel.send({ content: msg, allowedMentions: { parse: [] } });
      if (isSlash(context)) await reply(context, { content: `Pesan sukses terkirim ke ${targetChannel}!`, ephemeral: true });
    } else {
      const msg = (isSlash(context) ? context.options.getString("message") : args.join(" "))?.trim().slice(0, 1800);
      if (!msg) {
        if (isSlash(context)) await reply(context, { content: "Pesan tidak boleh kosong!", ephemeral: true });
        return;
      }
      if (context.channel?.isSendable()) {
        await context.channel.send({ content: msg, allowedMentions: { parse: [] } });
      }
      if (isSlash(context)) await reply(context, { content: "Pesan sukses terkirim!", ephemeral: true });
    }
  },
};

export default command;
