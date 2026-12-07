import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command, Prodi } from "../../types.js";
import { deferReply, getStringArg, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { getActiveSemester } from "../../lib/settings.js";
import { getProdiLabel } from "../../lib/academic.js";

const DAY_NAMES: Record<number, string> = {
  1: "Senin",
  2: "Selasa",
  3: "Rabu",
  4: "Kamis",
  5: "Jumat",
  6: "Sabtu",
  7: "Minggu",
};

const command: Command = {
  name: "dosen",
  aliases: ["lecturer", "pengajar"],
  category: "academic",
  description: "Cari jadwal mengajar dosen dan mata kuliah yang diampu di FTSDUAENAM",
  data: new SlashCommandBuilder()
    .setName("dosen")
    .setDescription("Cari jadwal mengajar dosen dan daftar mata kuliah di TaskPanel")
    .addStringOption((opt) =>
      opt.setName("nama").setDescription("Nama atau penggalan nama dosen (contoh: Wijaya, Sari, Budi)").setRequired(true),
    )
    .addStringOption((opt) =>
      opt
        .setName("prodi")
        .setDescription("Filter program studi (opsional)")
        .setRequired(false)
        .addChoices(
          { name: "Informatika", value: "INFORMATIKA" },
          { name: "Sains Data", value: "SAINS_DATA" },
          { name: "Informatika PSDKU Kebumen", value: "INFORMATIKA_PSDKU_KEBUMEN" },
        ),
    )
    .addIntegerOption((opt) =>
      opt.setName("semester").setDescription("Semester (1-8, default semester aktif)").setMinValue(1).setMaxValue(8),
    ),

  async run(_client, context, args) {
    const query = getStringArg(context, args, "nama", 0)?.trim();
    if (!query || query.length < 2) {
      await reply(context, {
        content: "❌ Masukkan minimal 2 huruf nama dosen. Contoh: `/dosen nama:Wijaya`",
        ephemeral: true,
      });
      return;
    }

    const prodiFilter = isSlash(context) ? (context.options.getString("prodi") as Prodi | null) : null;
    const semesterOpt = isSlash(context) ? context.options.getInteger("semester") : null;

    await deferReply(context);

    try {
      const targetSemester = semesterOpt ?? (await getActiveSemester());

      const schedules = await prisma.schedule.findMany({
        where: {
          semester: targetSemester,
          ...(prodiFilter ? { prodi: prodiFilter } : {}),
          lecturer: { contains: query, mode: "insensitive" },
        },
        include: { course: true },
        orderBy: [{ day: "asc" }, { startTime: "asc" }],
        take: 25,
      });

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Buka Jadwal Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/schedule`),
      );

      if (schedules.length === 0) {
        await reply(context, {
          content: `❌ Tidak ditemukan jadwal dosen dengan kata kunci **${query}** pada Semester ${targetSemester}.`,
          components: [row],
        });
        return;
      }

      // Group schedules by lecturer name (or normalized label)
      const grouped = new Map<string, string[]>();
      const seenSlots = new Set<string>();

      for (const s of schedules) {
        const lecturerName = s.lecturer?.trim() || "Dosen";
        const slotKey = `${lecturerName.toLowerCase()}|${s.day}|${s.startTime}|${s.prodi}|${s.kelas}|${s.courseName}`;
        if (seenSlots.has(slotKey)) continue;
        seenSlots.add(slotKey);

        const day = DAY_NAMES[s.day] || `Hari ${s.day}`;
        const courseTitle = s.course?.name || s.courseName;
        const roomText = s.room ? `Ruang \`${s.room}\`` : "Ruang `-`";
        const line = `• **${day} \`${s.startTime}-${s.endTime}\`** — ${courseTitle}\n  *${getProdiLabel(s.prodi)} Kelas ${s.kelas}* • ${roomText}`;

        const arr = grouped.get(lecturerName) ?? [];
        arr.push(line);
        grouped.set(lecturerName, arr);
      }

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle(`👨‍🏫 Pencarian Jadwal Dosen: "${query}"`)
        .setColor(BRAND_COLOR)
        .setDescription(`Menampilkan hasil pada **Semester ${targetSemester}**${prodiFilter ? ` (${getProdiLabel(prodiFilter)})` : ""}:`)
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      let fieldCount = 0;
      for (const [lecturerName, lines] of grouped.entries()) {
        if (fieldCount >= 6) break;
        const joined = lines.slice(0, 6).join("\n");
        const suffix = lines.length > 6 ? `\n*...dan ${lines.length - 6} sesi lainnya*` : "";
        embed.addFields({
          name: `👤 ${lecturerName.slice(0, 240)}`,
          value: `${joined}${suffix}`.slice(0, 1024),
          inline: false,
        });
        fieldCount++;
      }

      await reply(context, { embeds: [embed], components: [row] });
    } catch (error) {
      console.error("[Command /dosen]", error);
      await reply(context, { content: "❌ Gagal mencari jadwal dosen di database.", ephemeral: true });
    }
  },
};

export default command;
