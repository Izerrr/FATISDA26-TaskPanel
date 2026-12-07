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
  description: "Lihat notifikasi Web terbaru atau atur relay DM otomatis dari TaskPanel",
  data: new SlashCommandBuilder()
    .setName("notifikasi")
    .setDescription("Cek notifikasi TaskPanel Web & atur DM otomatis di Discord")
    .addStringOption((opt) =>
      opt
        .setName("dm")
        .setDescription("Nyalakan atau matikan relay notifikasi Web ke DM Discord kamu")
        .setRequired(false)
        .addChoices({ name: "Aktifkan DM Notifikasi", value: "on" }, { name: "Matikan DM Notifikasi", value: "off" }),
    ),

  async run(_client, context) {
    if (!isSlash(context)) {
      await reply(context, {
        content: "🔒 Demi menjaga privasi notifikasi akunmu, gunakan slash command `/notifikasi` (bukan prefix).",
      });
      return;
    }

    const author = getAuthor(context);
    const dmChoice = context.options.getString("dm");

    await deferReply(context, true);

    try {
      const optOutKey = `bot_dm_optout:${author.id}`;
      if (dmChoice === "on" || dmChoice === "off") {
        const disableDm = dmChoice === "off";
        await prisma.systemSetting.upsert({
          where: { key: optOutKey },
          create: { key: optOutKey, value: disableDm ? "true" : "false", description: "Discord DM Notification Preference" },
          update: { value: disableDm ? "true" : "false" },
        });
      }

      const [dbUser, optOutRow] = await Promise.all([
        findBotUser(author.id),
        prisma.systemSetting.findUnique({ where: { key: optOutKey } }).catch(() => null),
      ]);

      const dmEnabled = optOutRow?.value !== "true";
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
          `Status Relay DM Discord: **${dmEnabled ? "🟢 Aktif" : "🔕 Nonaktif"}**\n` +
            `Gunakan \`/notifikasi dm:off\` atau \`/notifikasi dm:on\` untuk mengubah preferensi DM.`,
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
