import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { findBotUser, getProdiLabel } from "../../lib/academic.js";

const command: Command = {
  name: "pengumuman",
  aliases: ["announce", "info"],
  category: "academic",
  description: "Lihat pengumuman resmi terbaru dari pengurus di TaskPanel",
  data: new SlashCommandBuilder()
    .setName("pengumuman")
    .setDescription("Lihat pengumuman terbaru dari pengurus & PJ di TaskPanel v4.0"),

  async run(_client, context) {
    const authorId = isSlash(context) ? context.user.id : context.author.id;
    await deferReply(context);

    try {
      const dbUser = await findBotUser(authorId);
      const now = new Date();

      const announcements = await prisma.announcement.findMany({
        where: {
          AND: [
            { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
            dbUser?.prodi ? { OR: [{ prodi: null }, { prodi: dbUser.prodi }] } : {},
            dbUser?.kelas ? { OR: [{ kelas: null }, { kelas: dbUser.kelas }] } : {},
          ],
        },
        include: { author: { select: { name: true, username: true } } },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        take: 6,
      });

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Buka Dashboard").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard`),
      );

      if (announcements.length === 0) {
        const emptyEmbed = new EmbedBuilder()
          .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
          .setTitle("📢 Pengumuman TaskPanel")
          .setColor(BRAND_COLOR)
          .setDescription("Belum ada pengumuman aktif untuk prodi/kelas kamu saat ini.")
          .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
          .setTimestamp();

        await reply(context, { embeds: [emptyEmbed], components: [row] });
        return;
      }

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle("📢 Pengumuman Terbaru TaskPanel")
        .setColor(BRAND_COLOR)
        .setDescription(
          dbUser?.prodi
            ? `Menampilkan pengumuman relevan untuk **${getProdiLabel(dbUser.prodi)}**${dbUser.kelas ? ` Kelas ${dbUser.kelas}` : ""}:`
            : "Menampilkan pengumuman terbaru angkatan:",
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      for (const a of announcements) {
        const pinBadge = a.isPinned ? "📌 " : "";
        const scopeBadge = a.prodi ? `${getProdiLabel(a.prodi)}${a.kelas ? ` Kls ${a.kelas}` : ""}` : "Semua Prodi";
        const authorName = a.author.name || a.author.username;
        const ts = Math.floor(new Date(a.createdAt).getTime() / 1000);
        const body = a.content.length > 260 ? `${a.content.slice(0, 257)}...` : a.content;

        embed.addFields({
          name: `${pinBadge}${a.title}`.slice(0, 250),
          value: `${body}\n— *${authorName} • ${scopeBadge} • <t:${ts}:R>*`,
          inline: false,
        });
      }

      await reply(context, { embeds: [embed], components: [row] });
    } catch (error) {
      console.error("[Command /pengumuman]", error);
      await reply(context, { content: "❌ Gagal mengambil pengumuman dari database.", ephemeral: true });
    }
  },
};

export default command;
