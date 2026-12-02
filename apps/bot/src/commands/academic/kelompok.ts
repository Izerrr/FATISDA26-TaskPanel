import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command, Kelas, Prodi } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { findBotUser, getProdiLabel } from "../../lib/academic.js";
import { fetchClassGroupTabs, findStudentTeams, getClassGroupSource } from "../../lib/classGroups.js";
import { getActiveSemester } from "../../lib/settings.js";

const command: Command = {
  name: "kelompok",
  aliases: ["team", "grup"],
  category: "academic",
  description: "Lihat pembagian kelompok kelas dari Ruang Kelas & tugas kelompok aktif kamu",
  data: new SlashCommandBuilder()
    .setName("kelompok")
    .setDescription("Cek pembagian kelompok kelas (Ruang Kelas) dan proyek kelompokmu")
    .addStringOption((opt) =>
      opt.setName("matkul").setDescription("Filter nama tab/matkul di spreadsheet kelompok").setRequired(false),
    )
    .addStringOption((opt) =>
      opt.setName("cari").setDescription("Cari nama mahasiswa atau NIM di daftar kelompok").setRequired(false),
    ),

  async run(_client, context, args) {
    const author = getAuthor(context);
    const tabQuery = isSlash(context) ? context.options.getString("matkul")?.trim() : undefined;
    const studentQuery = isSlash(context) ? context.options.getString("cari")?.trim() : args.join(" ").trim() || undefined;

    await deferReply(context);

    try {
      const dbUser = await findBotUser(author.id);
      const targetProdi: Prodi = dbUser?.prodi || "INFORMATIKA";
      const targetKelas: Kelas = (dbUser?.kelas || "B") as Kelas;
      const targetSemester = await getActiveSemester(dbUser?.semester);

      const [source, myGroupTasks] = await Promise.all([
        getClassGroupSource(targetProdi, targetKelas, targetSemester),
        dbUser
          ? prisma.task.findMany({
              where: {
                scope: "GROUP",
                status: { not: "DONE" },
                OR: [{ createdById: dbUser.id }, { members: { some: { userId: dbUser.id } } }],
              },
              include: { course: true, members: { select: { userId: true } } },
              take: 5,
            })
          : Promise.resolve([]),
      ]);

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle(`👥 Ruang Kelas & Kelompok — ${getProdiLabel(targetProdi)} Kelas ${targetKelas}`)
        .setColor(BRAND_COLOR)
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      const descParts: string[] = [];

      if (source) {
        const tabs = await fetchClassGroupTabs(source);
        if (tabQuery) {
          const matchedTabs = tabs.filter((t) => t.name.toLowerCase().includes(tabQuery.toLowerCase()));
          if (matchedTabs.length > 0) {
            const firstTab = matchedTabs[0];
            const filteredTeams = studentQuery
              ? firstTab.teams.filter(
                  (team) =>
                    team.name.toLowerCase().includes(studentQuery.toLowerCase()) ||
                    team.members.some(
                      (m) =>
                        m.name.toLowerCase().includes(studentQuery.toLowerCase()) ||
                        m.nim.toLowerCase().includes(studentQuery.toLowerCase()),
                    ),
                )
              : firstTab.teams;

            descParts.push(`📋 Sheet **${firstTab.name}** (${filteredTeams.length} kelompok ditampilkan):`);
            for (const tm of filteredTeams.slice(0, 8)) {
              const memberStr =
                tm.members.map((m) => `${m.role === "Ketua" ? "👑 " : ""}${m.name}${m.nim ? ` (\`${m.nim}\`)` : ""}`).join(", ") ||
                "_Belum terisi_";
              embed.addFields({
                name: `${tm.name}${tm.topic ? ` — ${tm.topic}` : ""}`.slice(0, 250),
                value: `${memberStr}${tm.link ? `\n🔗 [Link Kelompok](${tm.link})` : ""}`.slice(0, 1020),
                inline: false,
              });
            }
          } else {
            descParts.push(`Tab \`${tabQuery}\` tidak ditemukan. Tab tersedia: ${tabs.map((t) => `\`${t.name}\``).join(", ")}`);
          }
        } else {
          const searchNim = studentQuery || dbUser?.nim;
          const searchName = studentQuery || dbUser?.name || dbUser?.username || author.username;
          const assignments = findStudentTeams(tabs, searchNim, searchName);

          if (assignments.length > 0) {
            descParts.push(`🎯 Kelompok terdeteksi untuk **${searchName}**:`);
            for (const a of assignments.slice(0, 6)) {
              embed.addFields({
                name: `📌 ${a.tabName} → ${a.teamName} (${a.role})`,
                value: `${a.memberCount} anggota${a.topic ? ` • Topik: ${a.topic}` : ""}${a.link ? ` • [Link](${a.link})` : ""}`,
                inline: false,
              });
            }
          } else {
            descParts.push(
              `Belum ditemukan kecocokan otomatis di spreadsheet untuk **${searchName}**.\n` +
                `Tab tersedia: ${tabs.map((t) => `\`${t.name}\``).join(", ") || "-"}\n` +
                `💡 Coba \`/kelompok matkul:<nama_tab>\` atau lengkapi NIM di Profil Web.`,
            );
          }
        }
      } else {
        descParts.push(
          `Sumber Google Sheet kelompok untuk **${getProdiLabel(targetProdi)} Kelas ${targetKelas} (Sem ${targetSemester})** belum diatur oleh admin.`,
        );
      }

      if (myGroupTasks.length > 0) {
        embed.addFields({
          name: `🗂️ Proyek Tugas Kelompok Aktif (${myGroupTasks.length})`,
          value: myGroupTasks
            .map((t) => `• \`${t.id.slice(0, 8)}\` **${t.title}** (${t.members.length} anggota, \`${t.status}\`)`)
            .join("\n"),
          inline: false,
        });
      }

      embed.setDescription(descParts.join("\n"));

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Buka Ruang Kelas Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/class`),
      );

      await reply(context, { embeds: [embed], components: [row] });
    } catch (error) {
      console.error("[Command /kelompok]", error);
      await reply(context, { content: "❌ Gagal memuat data kelompok kelas.", ephemeral: true });
    }
  },
};

export default command;
