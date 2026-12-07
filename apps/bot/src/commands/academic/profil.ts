import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { findBotUser, getProdiLabel } from "../../lib/academic.js";
import { getActiveSemester } from "../../lib/settings.js";

const command: Command = {
  name: "profil",
  aliases: ["me", "profile"],
  category: "academic",
  description: "Lihat profil akademik, status akun tertaut (Google UNS & Discord), dan ringkasan tugas kamu",
  data: new SlashCommandBuilder()
    .setName("profil")
    .setDescription("Lihat profil TaskPanel v4.0, status tautan Google UNS + Discord, dan statistik tugas"),

  async run(_client, context) {
    if (!isSlash(context)) {
      await reply(context, {
        content: "🔒 Demi menjaga privasi data akademikmu, gunakan slash command `/profil` (bukan prefix).",
      });
      return;
    }

    const author = getAuthor(context);
    await deferReply(context, true);

    try {
      const dbUser = await findBotUser(author.id);

      if (!dbUser) {
        const emptyEmbed = new EmbedBuilder()
          .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
          .setTitle("👤 Profil Belum Tersinkron")
          .setColor(BRAND_COLOR)
          .setDescription(
            `Akun Discord **${author.username}** belum terhubung ke database TaskPanel Web.\n\n` +
              `Silakan masuk terlebih dahulu di [TaskPanel Web](${APP_URL}/login) atau klik tombol **Sync Discord** di sidebar web.`,
          )
          .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
          .setTimestamp();

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setLabel("Masuk ke TaskPanel").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/login`),
        );

        await reply(context, { embeds: [emptyEmbed], components: [row], ephemeral: true });
        return;
      }

      const [activeSemester, groupTasksCount, personalActiveCount, unreadNotifCount] = await Promise.all([
        getActiveSemester(dbUser.semester),
        prisma.task.count({
          where: {
            scope: "GROUP",
            status: { not: "DONE" },
            OR: [{ createdById: dbUser.id }, { members: { some: { userId: dbUser.id } } }],
          },
        }),
        prisma.task.count({
          where: {
            scope: "PERSONAL",
            status: { not: "DONE" },
            OR: [{ createdById: dbUser.id }, { assignedTo: dbUser.id }],
          },
        }),
        prisma.notification.count({ where: { userId: dbUser.id, isRead: false } }).catch(() => 0),
      ]);

      const googleLinked = dbUser.googleId ? `✅ Tertaut${dbUser.email ? ` (\`${dbUser.email}\`)` : ""}` : "❌ Belum ditautkan";
      const discordLinked = dbUser.discordId ? `✅ Tertaut (<@${dbUser.discordId}>)` : "❌ Belum ditautkan";
      const rolesStr = dbUser.roles.length > 0 ? dbUser.roles.map((r) => `\`${r}\``).join(", ") : "`STUDENT`";

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle(`🎓 Profil Mahasiswa — ${dbUser.name || dbUser.username}`)
        .setThumbnail(author.displayAvatarURL())
        .setColor(BRAND_COLOR)
        .addFields(
          { name: "🏫 Program Studi", value: getProdiLabel(dbUser.prodi), inline: true },
          { name: "🏷️ Kelas / Semester", value: `${dbUser.kelas ? `Kelas ${dbUser.kelas}` : "Belum Diatur"} • Sem ${activeSemester}`, inline: true },
          { name: "🪪 NIM", value: dbUser.nim ? `\`${dbUser.nim}\`` : "Belum diisi", inline: true },
          { name: "🛡️ Peran (Roles)", value: rolesStr, inline: false },
          { name: "🔗 Akun Discord", value: discordLinked, inline: true },
          { name: "🎓 Akun Google UNS", value: googleLinked, inline: true },
          {
            name: "📊 Ringkasan Pribadi",
            value: `• Tugas Personal Aktif: **${personalActiveCount}**\n• Tugas Kelompok Aktif: **${groupTasksCount}**\n• Notifikasi Web Belum Dibaca: **${unreadNotifCount}**`,
            inline: false,
          },
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Kelola Profil Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/profile`),
        new ButtonBuilder().setLabel("Ruang Kelas").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/class`),
      );

      await reply(context, { embeds: [embed], components: [row], ephemeral: true });
    } catch (error) {
      console.error("[Command /profil]", error);
      await reply(context, { content: "❌ Terjadi kesalahan saat memuat profil TaskPanel.", ephemeral: true });
    }
  },
};

export default command;
