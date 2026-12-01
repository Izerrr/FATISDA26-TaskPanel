import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command, Kelas, Prodi } from "../../types.js";
import { deferReply, getStringArg, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { isMissingTableError, prisma } from "../../lib/prisma.js";
import { findBotUser, getProdiLabel } from "../../lib/academic.js";

const command: Command = {
  name: "vault",
  aliases: ["materi", "modul", "rps"],
  category: "academic",
  description: "Cari tautan Google Drive, Modul Lab, dan Silabus RPS dari Course Vault",
  data: new SlashCommandBuilder()
    .setName("vault")
    .setDescription("Cari tautan Google Drive, Modul, & Silabus RPS di Course Vault v4.0")
    .addStringOption((opt) =>
      opt.setName("matkul").setDescription("Nama atau kode mata kuliah (kosongkan untuk melihat daftar)").setRequired(false),
    )
    .addStringOption((opt) =>
      opt
        .setName("prodi")
        .setDescription("Program studi (default: profil Anda)")
        .setRequired(false)
        .addChoices(
          { name: "Informatika", value: "INFORMATIKA" },
          { name: "Sains Data", value: "SAINS_DATA" },
          { name: "Informatika PSDKU Kebumen", value: "INFORMATIKA_PSDKU_KEBUMEN" },
        ),
    )
    .addStringOption((opt) =>
      opt
        .setName("kelas")
        .setDescription("Filter kelas (A/B/C/D/E)")
        .setRequired(false)
        .addChoices(
          { name: "Kelas A", value: "A" },
          { name: "Kelas B", value: "B" },
          { name: "Kelas C", value: "C" },
          { name: "Kelas D", value: "D" },
          { name: "Kelas E", value: "E" },
        ),
    ),

  async run(_client, context, args) {
    const authorId = isSlash(context) ? context.user.id : context.author.id;
    const query = getStringArg(context, args, "matkul")?.trim() ?? "";
    const prodiOpt = isSlash(context) ? (context.options.getString("prodi") as Prodi | null) : null;
    const kelasOpt = isSlash(context) ? (context.options.getString("kelas") as Kelas | null) : null;

    await deferReply(context);

    try {
      const dbUser = await findBotUser(authorId);
      const targetProdi: Prodi = prodiOpt || dbUser?.prodi || "INFORMATIKA";
      const targetKelas = kelasOpt || dbUser?.kelas || null;

      const vaults = await prisma.courseVault.findMany({
        where: {
          prodi: targetProdi,
          ...(targetKelas ? { OR: [{ kelas: targetKelas }, { kelas: null }] } : {}),
          ...(query
            ? {
                OR: [
                  { courseName: { contains: query, mode: "insensitive" } },
                  { course: { code: { contains: query, mode: "insensitive" } } },
                ],
              }
            : {}),
        },
        include: { course: { select: { id: true, code: true, name: true } } },
        orderBy: { courseName: "asc" },
        take: 10,
      });

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Buka Course Vault Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/courses`),
      );

      if (vaults.length === 0) {
        const emptyEmbed = new EmbedBuilder()
          .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
          .setTitle(`📚 Course Vault — ${getProdiLabel(targetProdi)}`)
          .setColor(BRAND_COLOR)
          .setDescription(
            query
              ? `Tidak ditemukan Course Vault untuk kata kunci **${query}**.\n💡 Cek daftar lengkap di Web Course Vault.`
              : `Belum ada data Course Vault untuk **${getProdiLabel(targetProdi)}**.`,
          )
          .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
          .setTimestamp();

        await reply(context, { embeds: [emptyEmbed], components: [row] });
        return;
      }

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle(`📚 Course Vault — ${getProdiLabel(targetProdi)}`)
        .setColor(BRAND_COLOR)
        .setDescription(
          `Menampilkan **${vaults.length}** repositori materi${query ? ` untuk \`${query}\`` : ""}${targetKelas ? ` (Kelas ${targetKelas})` : ""}:`,
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      for (const v of vaults) {
        const links: string[] = [];
        if (v.driveUrl) links.push(`[📁 Google Drive](${v.driveUrl})`);
        if (v.modulUrl) links.push(`[📖 Modul / Lab](${v.modulUrl})`);
        if (v.silabusUrl) links.push(`[📄 Silabus RPS](${v.silabusUrl})`);
        if (v.communityUrl) links.push(`[💬 Grup / Komunitas](${v.communityUrl})`);
        if (v.course?.id) links.push(`[🌐 Halaman Matkul](${APP_URL}/dashboard/courses/${v.course.id})`);

        const codeBadge = v.course?.code ? `\`${v.course.code}\` ` : "";
        const notesLine = v.notes ? `\n📝 ${v.notes.slice(0, 120)}${v.notes.length > 120 ? "..." : ""}` : "";
        const kelasBadge = v.kelas ? `Kelas ${v.kelas}` : "Semua Kelas";

        embed.addFields({
          name: `${codeBadge}${v.courseName} (${kelasBadge})`.slice(0, 250),
          value: (links.length > 0 ? links.join(" • ") : "_Belum ada tautan yang ditambahkan._") + notesLine,
          inline: false,
        });
      }

      await reply(context, { embeds: [embed], components: [row] });
    } catch (err) {
      if (isMissingTableError(err)) {
        await reply(context, { content: "⚠️ Tabel CourseVault belum tersedia di database.", ephemeral: true });
        return;
      }
      console.error("[Command /vault]", err);
      await reply(context, { content: "❌ Terjadi kesalahan saat mengambil Course Vault.", ephemeral: true });
    }
  },
};

export default command;
