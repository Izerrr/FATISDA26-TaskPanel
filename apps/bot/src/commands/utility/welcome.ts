import { GuildMember, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, reply } from "../../lib/context.js";
import { requirePermissions } from "../../lib/moderation.js";
import { createWelcomeEmbed } from "../../lib/welcomeEmbed.js";

const command: Command = {
  name: "welcome",
  category: "system",
  description: "Uji coba tampilan pesan sambutan (welcome)",
  data: new SlashCommandBuilder()
    .setName("welcome")
    .setDescription("Uji coba pengiriman pesan sambutan (welcome)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async run(_client, context) {
    const guild = context.guild;
    const member = context.member as GuildMember | null;
    if (!guild || !member) return;
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageGuild))) return;

    await deferReply(context);
    const embed = await createWelcomeEmbed(member, guild);
    await reply(context, { embeds: [embed] });
  },
};

export default command;
