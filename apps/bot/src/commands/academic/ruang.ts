import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command, Prodi } from "../../types.js";
import { deferReply, getStringArg, isSlash, reply } from "../../lib/context.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { resolveCampusBuilding } from "../../lib/campusBuildings.js";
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
  name: "ruang",
  aliases: ["ruangan", "room", "gedung"],
  category: "academic",
  description: "Cari info gedung, link Google Maps, dan jadwal penggunaan ruang kuliah/ujian",
  data: new SlashCommandBuilder()
    .setName("ruang")
    .setDescription("Cari lokasi gedung, Google Maps, dan jadwal pemakaian ruang kelas/lab")
    .addStringOption((opt) =>
      opt.setName("kode").setDescription("Kode/nama ruang (contoh: B302, UPT TIK, Pasca Lt.3, Lab B)").setRequired(true),
    )
    .addStringOption((opt) =>
      opt
        .setName("prodi")
        .setDescription("Filter program studi tertentu (opsional)")
        .setRequired(false)
        .addChoices(
          { name: "Informatika", value: "INFORMATIKA" },
          { name: "Sains Data", value: "SAINS_DATA" },
          { name: "Informatika PSDKU Kebumen", value: "INFORMATIKA_PSDKU_KEBUMEN" },
        ),
    ),

  async run(_client, context, args) {
    const query = getStringArg(context, args, "kode", 0)?.trim();
    if (!query) {
      await reply(context, {
        content: "❌ Masukkan kode atau nama ruang. Contoh: `/ruang kode:B302`",
        ephemeral: true,
      });
      return;
    }

    const prodiFilter = isSlash(context) ? (context.options.getString("prodi") as Prodi | null) : null;
    await deferReply(context);

    try {
      const building = resolveCampusBuilding(query);
      const activeSemester = await getActiveSemester();

      const [schedules, exams] = await Promise.all([
        prisma.schedule.findMany({
          where: {
            semester: activeSemester,
            ...(prodiFilter ? { prodi: prodiFilter } : {}),
            room: { contains: query, mode: "insensitive" },
          },
          include: { course: true },
          orderBy: [{ day: "asc" }, { startTime: "asc" }],
          take: 15,
        }),
        prisma.examSchedule.findMany({
          where: {
            semester: activeSemester,
            ...(prodiFilter ? { prodi: prodiFilter } : {}),
            room: { contains: query, mode: "insensitive" },
          },
          orderBy: [{ date: "asc" }, { startTime: "asc" }],
          take: 6,
        }),
      ]);

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle(`📍 Info Ruang: ${query.toUpperCase()}`)
        .setColor(BRAND_COLOR)
        .setFooter({ text: `Semester ${activeSemester} • ${FOOTER_TEXT}`, iconURL: FOOTER_ICON })
        .setTimestamp();

      if (building) {
        embed.setDescription(building.description);
        embed.addFields(
          { name: "🏛️ Gedung", value: building.name, inline: true },
          { name: "🏢 Unit / Area", value: building.facultyOrUnit, inline: true },
          ...(building.floorHint ? [{ name: "🪜 Perkiraan Lantai", value: building.floorHint, inline: true }] : []),
        );
      } else {
        embed.setDescription(
          "Gedung belum terpetakan otomatis. Berikut jadwal perkuliahan/ujian yang memakai kata kunci ruang tersebut:",
        );
      }

      if (schedules.length > 0) {
        const seen = new Set<string>();
        const lines: string[] = [];
        for (const s of schedules) {
          const dedupKey = `${s.day}|${s.startTime}|${s.courseName}|${s.prodi}|${s.kelas}`;
          if (seen.has(dedupKey)) continue;
          seen.add(dedupKey);
          const day = DAY_NAMES[s.day] || `Hari ${s.day}`;
          const courseTitle = s.course?.name || s.courseName;
          lines.push(
            `• **${day} \`${s.startTime}-${s.endTime}\`** — ${courseTitle} (*${getProdiLabel(s.prodi)} Kls ${s.kelas}*, \`${s.room ?? "-"}\`)`,
          );
          if (lines.length >= 8) break;
        }
        embed.addFields({ name: "📚 Jadwal Kuliah di Ruang Ini", value: lines.join("\n"), inline: false });
      } else {
        embed.addFields({
          name: "📚 Jadwal Kuliah di Ruang Ini",
          value: "*Tidak ada jadwal kuliah reguler yang cocok dengan kata kunci tersebut.*",
          inline: false,
        });
      }

      if (exams.length > 0) {
        const examLines = exams.map(
          (e) =>
            `• [${e.type}] **${e.courseName}** — ${e.dayName}, ${e.dateStr} \`${e.startTime}-${e.endTime}\` (*${getProdiLabel(e.prodi)} Kls ${e.kelas}*, \`${e.room}\`)`,
        );
        embed.addFields({ name: "📝 Jadwal Ujian di Ruang Ini", value: examLines.join("\n"), inline: false });
      }

      const components: ActionRowBuilder<ButtonBuilder>[] = [];
      if (building?.mapsUrl) {
        components.push(
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setLabel(building.code === "ONLINE" ? "Buka SPADA UNS" : "Buka di Google Maps")
              .setStyle(ButtonStyle.Link)
              .setURL(building.mapsUrl),
          ),
        );
      }

      await reply(context, { embeds: [embed], components });
    } catch (error) {
      console.error("[Command /ruang]", error);
      await reply(context, { content: "❌ Gagal mencari informasi ruangan di database.", ephemeral: true });
    }
  },
};

export default command;
