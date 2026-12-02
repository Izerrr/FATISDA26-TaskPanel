import { EmbedBuilder, SlashCommandBuilder, TextChannel } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, getStringArg, reply } from "../../lib/context.js";
import { BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { resolveConfiguredChannelId } from "../../lib/channels.js";

const command: Command = {
  name: "suggest",
  category: "utility",
  description: "Kirim saran ke channel suggestions server",
  data: new SlashCommandBuilder()
    .setName("suggest")
    .setDescription("Kirim saran ke channel suggestions")
    .addStringOption((option) => option.setName("saran").setDescription("Isi saran/rekomendasi untuk server").setRequired(true)),

  async run(_client, context, args) {
    const guild = context.guild;
    const currentChannel = context.channel as TextChannel | null;
    if (!guild || !currentChannel) return;

    const author = getAuthor(context);
    const suggestion = getStringArg(context, args, "saran");

    if (!suggestion) {
      await reply(context, {
        content: "❌ Contoh: `/suggest saran:Tambahkan channel diskusi proyek`",
        ephemeral: true,
      });
      return;
    }

    await deferReply(context, true);

    const suggestChannelId = await resolveConfiguredChannelId(guild, "suggest");
    const suggestChannel = suggestChannelId
      ? ((guild.channels.cache.get(suggestChannelId) ??
          (await guild.channels.fetch(suggestChannelId).catch(() => null))) as TextChannel | null)
      : null;

    const embed = new EmbedBuilder()
      .setAuthor({ name: author.tag, iconURL: author.displayAvatarURL() })
      .setTitle("💡 Saran Baru")
      .setDescription(suggestion)
      .setColor(BRAND_COLOR)
      .setTimestamp()
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON });

    const target = suggestChannel && suggestChannel.isSendable() ? suggestChannel : currentChannel;
    const sent = await target.send({ embeds: [embed] });
    await sent.react("👍").catch(() => {});
    await sent.react("👎").catch(() => {});

    if (target.id !== currentChannel.id) {
      await reply(context, { content: `✅ Saran kamu sudah dikirim ke ${target}!`, ephemeral: true });
    } else {
      await reply(context, { content: "✅ Saran kamu sudah diposting di channel ini!", ephemeral: true });
    }
  },
};

export default command;
