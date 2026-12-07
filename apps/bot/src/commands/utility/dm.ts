import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { getStringArg, reply } from "../../lib/context.js";
import { requirePermissions, resolveTargetMember } from "../../lib/moderation.js";

const command: Command = {
  name: "dm",
  category: "utility",
  description: "Mengirimkan pesan langsung (DM) ke member server lewat bot",
  data: new SlashCommandBuilder()
    .setName("dm")
    .setDescription("Mengirimkan pesan langsung (DM) ke member server")
    .addUserOption((option) => option.setName("target").setDescription("Member target di server ini").setRequired(true))
    .addStringOption((option) => option.setName("pesan").setDescription("Isi pesan yang ingin dikirim").setMaxLength(1800).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async run(_client, context, args) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageMessages))) return;
    if (!context.guild) return;

    const targetMember = await resolveTargetMember(context, args);
    const messageContent = getStringArg(context, args, "pesan", 1)?.trim().slice(0, 1800);

    if (!targetMember || targetMember.user.bot) {
      await reply(context, { content: "❌ Member tidak ditemukan di server ini.", ephemeral: true });
      return;
    }
    if (!messageContent) {
      await reply(context, { content: "❌ Mohon tulis isi pesan yang ingin dikirim.", ephemeral: true });
      return;
    }

    try {
      await targetMember.user.send({ content: messageContent, allowedMentions: { parse: [] } });
      await reply(context, { content: `✅ Sukses mengirimkan DM ke **${targetMember.user.tag}**.`, ephemeral: true });
    } catch {
      await reply(context, {
        content: `❌ Gagal mengirimkan DM ke ${targetMember.user.tag} (Mungkin DM mereka ditutup).`,
        ephemeral: true,
      });
    }
  },
};

export default command;
