import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder, version } from "discord.js";
import { Command, ExtendedClient } from "../../types.js";
import { deferReply, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BOT_VERSION, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";

const command: Command = {
  name: "botinfo",
  category: "general",
  description: "Menampilkan informasi teknis, versi V4.0, dan statistik bot",
  data: new SlashCommandBuilder()
    .setName("botinfo")
    .setDescription("Menampilkan informasi teknis dan statistik bot FATISDA26"),

  async run(client: ExtendedClient, context) {
    await deferReply(context);

    const uptime = process.uptime();
    const days = Math.floor(uptime / (3600 * 24));
    const hours = Math.floor((uptime % (3600 * 24)) / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const uptimeString = `${days}d ${hours}h ${minutes}m`;

    let dbStatus = "🟢 Terhubung";
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = "🔴 Gangguan";
    }

    const embed = new EmbedBuilder()
      .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
      .setTitle(`ℹ️ FATISDA26 Assistant • v${BOT_VERSION}`)
      .setColor(BRAND_COLOR)
      .setThumbnail(client.user?.displayAvatarURL() ?? FOOTER_ICON)
      .addFields(
        { name: "🤖 Bot Name", value: client.user?.username ?? "Unknown", inline: true },
        { name: "🏷️ Versi Sistem", value: `TaskPanel v${BOT_VERSION}`, inline: true },
        { name: "⚡ Commands", value: `${client.commands.size} perintah`, inline: true },
        { name: "⏱️ Uptime", value: uptimeString, inline: true },
        { name: "📦 Node.js", value: process.version, inline: true },
        { name: "🛡️ Discord.js", value: `v${version}`, inline: true },
        { name: "🗄️ Database", value: dbStatus, inline: true },
        { name: "💾 Memory", value: `${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)} MB`, inline: true },
        { name: "🌐 Guilds", value: `${client.guilds.cache.size} server`, inline: true },
      )
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
      .setTimestamp();

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setLabel("Buka TaskPanel Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard`),
    );

    await reply(context, { embeds: [embed], components: [row] });
  },
};

export default command;
