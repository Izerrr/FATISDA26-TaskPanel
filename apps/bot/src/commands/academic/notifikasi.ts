import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { isMissingTableError, prisma } from "../../lib/prisma.js";
import { findBotUser } from "../../lib/academic.js";

const command: Command = {
  name: "notifikasi",
  aliases: ["notif"],
  category: "academic",
  description: "Lihat notifikasi Web TaskPanel terbaru kamu",
  data: new SlashCommandBuilder()
    .setName("notifikasi")
    .setDescription("Cek notifikasi TaskPanel Web terbaru kamu"),

  async run(_client, context) {
    if (!isSlash(context)) {
      await reply(context, {
        content: "🔒 Demi menjaga privasi notifikasi akunmu, gunakan slash command `/notifikasi` (bukan prefix).",
      });
      return;
    }

    const author = getAuthor(context);

    await deferReply(context, true);

    try {
      const dbUser = await findBotUser(author.id);

      const notifications = dbUser
        ? await prisma.notification
            .findMany({
              where: { userId: dbUser.id },
              orderBy: [{ isRead: "asc" }, { createdAt: "desc" }],
              take: 6,
            })
            .catch((err) => {
              if (isMissingTableError(err)) return [];
              throw err;
            })
        : [];

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle("🔔 Pusat Notifikasi TaskPanel")
        .setColor(BRAND_COLOR)
        .setDescription(
          "Relay DM Discord: **🔕 Dinonaktifkan untuk semua user**\n" +
            "Semua pengingat kuliah, tugas, dan informasi dikirim melalui **channel server Discord** & **TaskPanel Web**.",
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      if (notifications.length > 0) {
        embed.addFields({
          name: "📬 Notifikasi Terbaru",
          value: notifications
            .map((n) => {
              const dot = n.isRead ? "▫️" : "🔵";
              const ts = Math.floor(new Date(n.createdAt).getTime() / 1000);
              return `${dot} **${n.title}** (<t:${ts}:R>)\n   ${n.body.slice(0, 110)}`;
            })
            .join("\n\n")
            .slice(0, 1020),
          inline: false,
        });
      } else {
        embed.addFields({ name: "📬 Notifikasi Terbaru", value: "_Belum ada notifikasi baru._", inline: false });
      }

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Buka Dashboard").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard`),
      );

      await reply(context, { embeds: [embed], components: [row], ephemeral: true });
    } catch (error) {
      console.error("[Command /notifikasi]", error);
      await reply(context, { content: "❌ Gagal memuat pengaturan notifikasi.", ephemeral: true });
    }
  },
};

export default command;
