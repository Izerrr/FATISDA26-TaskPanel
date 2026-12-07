import { EmbedBuilder, PermissionFlagsBits, PermissionsBitField, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { reply } from "../../lib/context.js";
import { BRAND_COLOR } from "../../lib/constants.js";
import { requirePermissions } from "../../lib/moderation.js";

const DEFAULT_INVITE_PERMISSIONS = new PermissionsBitField([
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.EmbedLinks,
  PermissionFlagsBits.AttachFiles,
  PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.UseExternalEmojis,
  PermissionFlagsBits.Connect,
  PermissionFlagsBits.Speak,
]).bitfield.toString();

const command: Command = {
  name: "invite",
  description: "Mendapatkan tautan undangan resmi untuk bot ini (Admin)",
  data: new SlashCommandBuilder()
    .setName("invite")
    .setDescription("Mendapatkan tautan undangan resmi untuk bot ini (Admin)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async run(client, context) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageGuild))) return;
    if (!client.user?.id) {
      await reply(context, { content: "❌ Client bot belum siap.", ephemeral: true });
      return;
    }

    const inviteLink = `https://discord.com/api/oauth2/authorize?client_id=${client.user.id}&permissions=${DEFAULT_INVITE_PERMISSIONS}&scope=bot%20applications.commands`;

    const embed = new EmbedBuilder()
      .setTitle("🔗 Invite FTSDUAENAM Assistant")
      .setDescription(`Klik [Di Sini](${inviteLink}) untuk mengundang bot ini dengan izin standar!`)
      .setColor(BRAND_COLOR)
      .setTimestamp();

    await reply(context, { embeds: [embed], ephemeral: true });
  },
};

export default command;
