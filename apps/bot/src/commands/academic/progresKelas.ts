import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command, Kelas, Prodi } from "../../types.js";
import { deferReply, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { isMissingTableError, prisma } from "../../lib/prisma.js";
import { findBotUser, getProdiLabel, hasTaskPanelPrivilege, memberHasDiscordAdminPerm } from "../../lib/academic.js";
import { isAuthorizedGuild } from "../../lib/roles.js";

const command: Command = {
  name: "progres-kelas",
  aliases: ["stats-kelas"],
  category: "academic",
  description: "Pantau tingkat penyelesaian tugas kelas & adopsi akun Dual-Auth (PJ/Admin)",
  data: new SlashCommandBuilder()
    .setName("progres-kelas")
    .setDescription("Pantau statistik penyelesaian tugas kelas & akun mahasiswa (PJ/Admin)")
    .addStringOption((opt) =>
      opt
        .setName("kelas")
        .setDescription("Target kelas (default: kelas profil Anda)")
        .setRequired(false)
        .addChoices(
          { name: "Kelas A", value: "A" },
          { name: "Kelas B", value: "B" },
          { name: "Kelas C", value: "C" },
          { name: "Kelas D", value: "D" },
          { name: "Kelas E", value: "E" },
        ),
    )
    .addStringOption((opt) =>
      opt
        .setName("prodi")
        .setDescription("Program studi target (default: prodi profil Anda)")
        .setRequired(false)
        .addChoices(
          { name: "Informatika", value: "INFORMATIKA" },
          { name: "Sains Data", value: "SAINS_DATA" },
          { name: "Informatika PSDKU Kebumen", value: "INFORMATIKA_PSDKU_KEBUMEN" },
        ),
    ),

  async run(_client, context, args) {
    if (!isAuthorizedGuild(context.guildId)) {
      await reply(context, {
        content: "❌ Perintah ini hanya tersedia di server Discord resmi FTSDUAENAM.",
        ephemeral: true,
      });
      return;
    }
    const authorId = isSlash(context) ? context.user.id : context.author.id;
    await deferReply(context);

    try {
      const dbUser = await findBotUser(authorId);
      const allowed = memberHasDiscordAdminPerm(context.member) || hasTaskPanelPrivilege(dbUser?.roles);

      if (!allowed) {
        await reply(context, {
          content: "❌ Fitur ini khusus untuk **PJ Kelas**, **PJ Matkul**, **Ketua Angkatan**, atau **Admin**.",
          ephemeral: true,
        });
        return;
      }

      const targetProdi: Prodi = (isSlash(context) ? (context.options.getString("prodi") as Prodi | null) : null) || dbUser?.prodi || "INFORMATIKA";
      const targetKelas: Kelas = ((isSlash(context) ? (context.options.getString("kelas") as Kelas | null) : (args[0]?.toUpperCase() as Kelas | null)) || dbUser?.kelas || "B") as Kelas;

      const [totalStudents, dualAuthStudents, classTasks] = await Promise.all([
        prisma.user.count({ where: { prodi: targetProdi, kelas: targetKelas } }),
        prisma.user.count({
          where: {
            prodi: targetProdi,
            kelas: targetKelas,
            discordId: { not: null },
            googleId: { not: null },
          },
        }),
        prisma.task.findMany({
          where: {
            scope: "CLASS",
            prodi: targetProdi,
            OR: [{ kelas: targetKelas }, { kelas: null }],
            status: { not: "DONE" },
          },
          include: {
            course: { select: { code: true } },
          },
          orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
          take: 6,
        }),
      ]);

      let progressByTask = new Map<string, { done: number; inProgress: number }>();
      if (classTasks.length > 0) {
        try {
          const rows = await prisma.taskUserProgress.findMany({
            where: {
              taskId: { in: classTasks.map((t) => t.id) },
              user: { prodi: targetProdi, kelas: targetKelas },
            },
            select: { taskId: true, status: true },
          });
          for (const r of rows) {
            const cur = progressByTask.get(r.taskId) ?? { done: 0, inProgress: 0 };
            if (r.status === "DONE") cur.done++;
            if (r.status === "IN_PROGRESS" || r.status === "NEED_REVIEW") cur.inProgress++;
            progressByTask.set(r.taskId, cur);
          }
        } catch (err) {
          if (!isMissingTableError(err)) throw err;
        }
      }

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle(`📊 Progres Kelas — ${getProdiLabel(targetProdi)} Kelas ${targetKelas}`)
        .setColor(BRAND_COLOR)
        .addFields(
          { name: "👥 Mahasiswa Terdata", value: `**${totalStudents}** akun`, inline: true },
          {
            name: "🔗 Dual-Auth (Google+Discord)",
            value: `**${dualAuthStudents}/${totalStudents}** (${totalStudents > 0 ? Math.round((dualAuthStudents / totalStudents) * 100) : 0}%)`,
            inline: true,
          },
          { name: "📌 Tugas Kelas Aktif", value: `**${classTasks.length}** tugas`, inline: true },
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      if (classTasks.length > 0) {
        const denom = Math.max(totalStudents, 1);
        const lines = classTasks.map((t) => {
          const counts = progressByTask.get(t.id) ?? { done: 0, inProgress: 0 };
          const pct = Math.round((counts.done / denom) * 100);
          const tag = t.course?.code ? `\`${t.course.code}\` ` : "";
          return `• ${tag}**${t.title}**\n  ✅ ${counts.done}/${totalStudents} selesai (${pct}%) · ⏳ ${counts.inProgress} mengerjakan`;
        });
        embed.addFields({ name: "📋 Rincian Progres Tugas Kelas", value: lines.join("\n\n").slice(0, 1020), inline: false });
      }

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Analytics Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/analytics`),
      );

      await reply(context, { embeds: [embed], components: [row] });
    } catch (error) {
      console.error("[Command /progres-kelas]", error);
      await reply(context, { content: "❌ Gagal memuat statistik progres kelas.", ephemeral: true });
    }
  },
};

export default command;
