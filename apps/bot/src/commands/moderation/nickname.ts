import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { getStringArg, reply } from "../../lib/context.js";
import { assertModeratorHierarchy, requirePermissions, resolveTargetMember } from "../../lib/moderation.js";

const command: Command = {
  name: "nickname",
  aliases: ["nick"],
  category: "moderation",
  description: "Ganti nickname seorang member",
  data: new SlashCommandBuilder()
    .setName("nickname")
    .setDescription("Mengubah nama panggilan (nickname) seorang member server")
    .addUserOption((option) => option.setName("target").setDescription("Member yang ingin diganti namanya").setRequired(true))
    .addStringOption((option) => option.setName("name").setDescription("Nickname baru (maks 32 karakter)").setMaxLength(32).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames),

  async run(_client, context, args) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageNicknames))) return;

    const targetMember = await resolveTargetMember(context, args);
    if (!targetMember) {
      await reply(context, { content: "Please mention a user or provide a valid ID.", ephemeral: true });
      return;
    }

    if (!(await assertModeratorHierarchy(context, targetMember))) return;

    const newNick = getStringArg(context, args, "name", 1)?.trim();
    if (!newNick || newNick.length > 32) {
      await reply(context, { content: "Nickname harus 1–32 karakter.", ephemeral: true });
      return;
    }

    if (!targetMember.manageable) {
      await reply(context, { content: "I can't change this member's nickname (role hierarchy issue).", ephemeral: true });
      return;
    }

    try {
      await targetMember.setNickname(newNick);
    } catch {
      await reply(context, { content: "Failed to change nickname.", ephemeral: true });
      return;
    }

    await reply(context, { content: `✅ Changed **${targetMember.user.tag}**'s nickname to **${newNick}**` });
  },
};

export default command;
