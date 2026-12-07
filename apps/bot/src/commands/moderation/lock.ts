import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, isSlash, reply } from "../../lib/context.js";
import { requirePermissions } from "../../lib/moderation.js";

const command: Command = {
  name: "lock",
  category: "moderation",
  description: "Lock/unlock semua channel di server",
  data: new SlashCommandBuilder()
    .setName("lock")
    .setDescription("Mengunci atau membuka kunci pengiriman pesan untuk seluruh channel")
    .addStringOption((option) =>
      option
        .setName("status")
        .setDescription("Nyalakan (on) atau matikan (off) penguncian server")
        .setRequired(true)
        .addChoices({ name: "on (Lock All)", value: "on" }, { name: "off (Unlock All)", value: "off" })
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  async run(_client, context, args) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageChannels))) return;

    const guild = context.guild;
    if (!guild) return;

    const statusInput = (isSlash(context) ? context.options.getString("status") : args[0])?.toLowerCase();
    if (statusInput !== "on" && statusInput !== "off") {
      await reply(context, { content: "Usage: `/lock status:on` atau `/lock status:off` (`a!lock on|off`)", ephemeral: true });
      return;
    }

    await deferReply(context);

    const channels = guild.channels.cache.filter(
      (ch) => ch.type === ChannelType.GuildText || ch.type === ChannelType.GuildAnnouncement || ch.type === ChannelType.GuildForum,
    );
    const sendMessagesValue = statusInput === "on" ? false : null;

    await Promise.allSettled(
      Array.from(channels.values()).map((ch) =>
        "permissionOverwrites" in ch
          ? ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: sendMessagesValue }).catch(() => {})
          : Promise.resolve(),
      ),
    );

    await reply(context, {
      content: statusInput === "on" ? "🔒 Locked all channels." : "🔓 Unlocked all channels.",
    });
  },
};

export default command;
