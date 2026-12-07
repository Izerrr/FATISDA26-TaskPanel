import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, reply } from "../../lib/context.js";
import { BRAND_COLOR, FOOTER_TEXT, FOOTER_ICON, APP_URL } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { getActiveSemester, getExamModeConfig } from "../../lib/settings.js";

const command: Command = {
  name: "panel",
  category: "academic",
  description: "Tautan cepat dan ringkasan status FTSDUAENAM TaskPanel",
  data: new SlashCommandBuilder().setName("panel").setDescription("Tautan cepat dan ringkasan status FTSDUAENAM TaskPanel"),

  async run(_client, context) {
    await deferReply(context);

    try {
      const [activeClassCount, activeGroupCount, totalCoursesCount, totalVaultsCount, activeSemester, examMode] =
        await Promise.all([
          prisma.task.count({
            where: {
              scope: "CLASS",
              status: { in: ["TODO", "WAITING", "IN_PROGRESS", "NEED_REVIEW"] },
            },
          }),
          prisma.task.count({
            where: {
              scope: "GROUP",
              status: { in: ["TODO", "WAITING", "IN_PROGRESS", "NEED_REVIEW"] },
            },
          }),
          prisma.course.count(),
          prisma.courseVault.count().catch(() => 0),
          getActiveSemester(),
          getExamModeConfig(),
        ]);

      const embed = new EmbedBuilder()
        .setTitle("🎓 FTSDUAENAM TaskPanel Web v4.0")
        .setColor(BRAND_COLOR)
        .setDescription(
          "TaskPanel adalah platform akademik terintegrasi untuk mahasiswa Informatika & Sains Data **FTSDUAENAM** (FATISDA UNS).\n" +
            "Kelola tugas Kelas, Kelompok & Personal, Course Vault, Jadwal Kuliah/UTS-UAS, dan Forum Diskusi dalam satu tempat." +
            (examMode.enabled ? `\n\n⚡ **Mode Ujian (${examMode.activeType}) Sedang Aktif** — Semester ${activeSemester}` : `\n\n📘 **Semester Aktif:** Semester ${activeSemester}`),
        )
        .addFields(
          {
            name: "📌 Tugas Kelas",
            value: `**${activeClassCount}** tugas aktif`,
            inline: true,
          },
          {
            name: "👥 Tugas Kelompok",
            value: `**${activeGroupCount}** proyek aktif`,
            inline: true,
          },
          {
            name: "📚 Matkul & Vault",
            value: `**${totalCoursesCount}** MK • **${totalVaultsCount}** Vault`,
            inline: true,
          },
          {
            name: "⚡ Perintah TaskPanel v4.0",
            value:
              "`/jadwal` `/sekarang` `/ruang` `/dosen` `/ujian` `/tugas` `/ai-tugas` `/tugas-buat` `/tugas-status` `/vault` `/saran-vault` `/kelompok` `/diskusi` `/kalender` `/pengumuman` `/notifikasi` `/progres-kelas` `/profil`\n" +
              "⚙️ Admin: `/channel-setup` `/role-setup` `/botinfo` (`/health`)\n" +
              "💡 *Klik kanan pesan apa saja → **Apps** → **Simpan ke TaskPanel** untuk simpan tugas instan!*",
            inline: false,
          },
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Dashboard").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard`),
        new ButtonBuilder().setLabel("Tugas Kanban").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/tasks`),
        new ButtonBuilder().setLabel("Jadwal & Ujian").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/schedule`),
        new ButtonBuilder().setLabel("Course Vault").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/courses`),
        new ButtonBuilder().setLabel("Ruang Kelas").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/class`),
      );

      await reply(context, {
        embeds: [embed],
        components: [row],
      });
    } catch (error) {
      console.error("[Command /panel]", error);
      await reply(context, {
        content: "❌ Terjadi kesalahan saat memuat ringkasan TaskPanel.",
        ephemeral: true,
      });
    }
  },
};

export default command;
