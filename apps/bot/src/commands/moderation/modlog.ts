import { ChannelType, PermissionFlagsBits, SlashCommandBuilder, TextChannel } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { requirePermissions } from "../../lib/moderation.js";
import { getModLogChannelId, setModLogChannelId } from "../../lib/modLog.js";

const command: Command = {
  name: "modlog",
  category: "moderation",
  description: "Atur channel log audit moderasi server (#mod-log)",
  data: new SlashCommandBuilder()
    .setName("modlog")
    .setDescription("Atur atau nonaktifkan channel #mod-log untuk audit ban, kick, mute, dan warn")
    .addChannelOption((opt) =>
      opt
        .setName("channel")
        .setDescription("Pilih text channel tujuan log moderasi")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false),
    )
    .addBooleanOption((opt) => opt.setName("nonaktifkan").setDescription("Matikan pencatatan #mod-log").setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async run(_client, context) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageGuild))) return;
    if (!context.guild) return;

    const author = getAuthor(context);
    const disable = isSlash(context) ? Boolean(context.options.getBoolean("nonaktifkan")) : false;
    const channel = isSlash(context) ? (context.options.getChannel("channel") as TextChannel | null) : null;

    await deferReply(context, true);

    if (disable) {
      await setModLogChannelId(context.guild.id, null, author.id);
      await reply(context, { content: "🔕 Channel `#mod-log` telah dinonaktifkan.", ephemeral: true });
      return;
    }

    if (channel) {
      await setModLogChannelId(context.guild.id, channel.id, author.id);
      await reply(context, {
        content: `✅ Channel log moderasi diatur ke ${channel} dan tersimpan permanen di PostgreSQL!`,
        ephemeral: true,
      });
      return;
    }

    const currentId = await getModLogChannelId(context.guild.id);
    await reply(context, {
      content: currentId
        ? `ℹ️ Channel \`#mod-log\` saat ini: <#${currentId}>.\nGunakan \`/modlog channel:#channel\` untuk mengubah.`
        : "ℹ️ Channel `#mod-log` belum diatur. Jalankan `/modlog channel:#channel` untuk mengaktifkannya.",
      ephemeral: true,
    });
  },
};

export default command;
