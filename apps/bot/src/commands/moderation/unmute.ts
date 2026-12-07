import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { getAuthor, reply } from "../../lib/context.js";
import { assertModeratorHierarchy, requirePermissions, resolveTargetMember } from "../../lib/moderation.js";
import { sendModLog } from "../../lib/modLog.js";

const command: Command = {
  name: "unmute",
  category: "moderation",
  description: "Mengembalikan akses bicara member (lepas timeout)",
  data: new SlashCommandBuilder()
    .setName("unmute")
    .setDescription("Mengembalikan akses bicara seorang member (lepas timeout)")
    .addUserOption((option) => option.setName("target").setDescription("Member yang ingin di-unmute").setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  async run(_client, context, args) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ModerateMembers))) return;

    const author = getAuthor(context);
    const memberTarget = await resolveTargetMember(context, args);

    if (!memberTarget) {
      await reply(context, { content: "❌ Member tidak ditemukan.", ephemeral: true });
      return;
    }

    if (!(await assertModeratorHierarchy(context, memberTarget))) return;

    if (!memberTarget.isCommunicationDisabled()) {
      await reply(context, { content: `ℹ️ **${memberTarget.user.username}** sedang tidak dalam status mute/timeout.`, ephemeral: true });
      return;
    }

    if (!memberTarget.moderatable) {
      await reply(context, { content: "❌ Tidak bisa melepas timeout member ini (hierarki role).", ephemeral: true });
      return;
    }

    try {
      await memberTarget.timeout(null, `Unmute oleh ${author.tag}`);
      await reply(context, { content: `🔊 Timeout untuk <@${memberTarget.user.id}> telah dilepas.` });
      await sendModLog({
        guild: memberTarget.guild,
        action: "Unmute Member",
        moderator: author,
        target: memberTarget.user,
        color: 0x10b981,
      });
    } catch {
      await reply(context, { content: "❌ Gagal melepas timeout member tersebut.", ephemeral: true });
    }
  },
};

export default command;
