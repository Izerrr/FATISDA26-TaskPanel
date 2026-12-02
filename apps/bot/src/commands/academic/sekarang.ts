import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command, Kelas, Prodi } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { getActiveSemester } from "../../lib/settings.js";
import { findBotUser, getProdiLabel, matchesAgamaCourse } from "../../lib/academic.js";
import { formatRoomWithLocation } from "../../lib/campusBuildings.js";
import { getWibDayBounds } from "../../lib/dateParser.js";

function toMinutes(timeStr: string): number | null {
  const m = timeStr.trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  return Number.isNaN(h) || Number.isNaN(min) ? null : h * 60 + min;
}

function formatDuration(mins: number): string {
  const abs = Math.max(0, Math.round(mins));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h > 0 && m > 0) return `${h} jam ${m} menit`;
  if (h > 0) return `${h} jam`;
  return `${m} menit`;
}

const command: Command = {
  name: "sekarang",
  aliases: ["now", "live", "kelas-sekarang"],
  category: "academic",
  description: "Cek kuliah atau ujian yang sedang berlangsung & berikutnya hari ini (WIB)",
  data: new SlashCommandBuilder()
    .setName("sekarang")
    .setDescription("Live Class Tracker: cek kelas/ujian yang sedang jalan & selanjutnya hari ini")
    .addStringOption((opt) =>
      opt
        .setName("prodi")
        .setDescription("Program studi (default sesuai profil kamu)")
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
        .setDescription("Kelas (default sesuai profil kamu)")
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
    const author = getAuthor(context);
    await deferReply(context);

    try {
      const dbUser = await findBotUser(author.id);
      const prodiArg = isSlash(context)
        ? (context.options.getString("prodi") as Prodi | null)
        : (args[0]?.toUpperCase() as Prodi | undefined);
      const kelasArg = isSlash(context)
        ? (context.options.getString("kelas") as Kelas | null)
        : (args[1]?.toUpperCase() as Kelas | undefined);

      const targetProdi: Prodi = prodiArg || dbUser?.prodi || "INFORMATIKA";
      const targetKelas: Kelas = kelasArg || dbUser?.kelas || "A";
      const activeSemester = await getActiveSemester();

      const shiftedNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMins = shiftedNow.getUTCHours() * 60 + shiftedNow.getUTCMinutes();
      const timeClock = `${String(shiftedNow.getUTCHours()).padStart(2, "0")}:${String(shiftedNow.getUTCMinutes()).padStart(2, "0")} WIB`;
      const { startUtc, endUtc, isoDayOfWeek } = getWibDayBounds(0);

      const [rawSchedules, todayExams] = await Promise.all([
        prisma.schedule.findMany({
          where: {
            prodi: targetProdi,
            kelas: targetKelas,
            semester: activeSemester,
            day: isoDayOfWeek,
          },
          include: { course: true },
          orderBy: { startTime: "asc" },
        }),
        prisma.examSchedule.findMany({
          where: {
            prodi: targetProdi,
            kelas: targetKelas,
            semester: activeSemester,
            date: { gte: startUtc, lte: endUtc },
          },
          orderBy: { startTime: "asc" },
        }),
      ]);

      // Deduplicate regular schedules
      const filteredSchedules = rawSchedules.filter((s) => matchesAgamaCourse(s.courseName, "ISLAM"));
      const uniqueMap = new Map<string, (typeof rawSchedules)[number]>();
      for (const s of filteredSchedules) {
        const key = `${s.startTime}|${s.endTime}|${s.room ?? ""}|${s.courseName.toLowerCase().trim()}`;
        if (!uniqueMap.has(key)) uniqueMap.set(key, s);
      }

      type LiveSession = {
        kind: "KULIAH" | "UJIAN";
        title: string;
        startTime: string;
        endTime: string;
        startMins: number;
        endMins: number;
        room: string | null;
        extra?: string | null;
      };

      const sessions: LiveSession[] = [];
      for (const s of uniqueMap.values()) {
        const st = toMinutes(s.startTime);
        const en = toMinutes(s.endTime);
        if (st === null || en === null) continue;
        sessions.push({
          kind: "KULIAH",
          title: s.course?.name || s.courseName,
          startTime: s.startTime,
          endTime: s.endTime,
          startMins: st,
          endMins: en,
          room: s.room,
          extra: s.lecturer,
        });
      }

      for (const e of todayExams.filter((x) => matchesAgamaCourse(x.courseName, "ISLAM"))) {
        const st = toMinutes(e.startTime);
        const en = toMinutes(e.endTime);
        if (st === null || en === null) continue;
        sessions.push({
          kind: "UJIAN",
          title: `[${e.type}] ${e.courseName}`,
          startTime: e.startTime,
          endTime: e.endTime,
          startMins: st,
          endMins: en,
          room: e.room,
        });
      }

      sessions.sort((a, b) => a.startMins - b.startMins);

      const ongoing = sessions.filter((s) => currentMins >= s.startMins && currentMins < s.endMins);
      const upcoming = sessions.filter((s) => s.startMins > currentMins);
      const finished = sessions.filter((s) => s.endMins <= currentMins);

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle(`⏱️ Live Tracker — ${getProdiLabel(targetProdi)} Kelas ${targetKelas}`)
        .setColor(ongoing.length > 0 ? 0x10b981 : BRAND_COLOR)
        .setDescription(`Waktu server saat ini: **${timeClock}** • Semester ${activeSemester}`)
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      if (ongoing.length > 0) {
        embed.addFields({
          name: "🟢 Sedang Berlangsung Sekarang",
          value: ongoing
            .map(
              (s) =>
                `• **${s.title}** (${s.kind})\n  ⏰ \`${s.startTime} - ${s.endTime} WIB\` *(sisa ${formatDuration(s.endMins - currentMins)})*\n  ${formatRoomWithLocation(s.room)}${s.extra ? ` • 👤 ${s.extra}` : ""}`,
            )
            .join("\n\n"),
          inline: false,
        });
      } else {
        embed.addFields({
          name: "🟢 Sedang Berlangsung Sekarang",
          value: sessions.length === 0 ? "🏖️ *Tidak ada jadwal kuliah/ujian hari ini.*" : "☕ *Jam kosong / istirahat saat ini.*",
          inline: false,
        });
      }

      if (upcoming.length > 0) {
        embed.addFields({
          name: "⏭️ Berikutnya Hari Ini",
          value: upcoming
            .slice(0, 4)
            .map(
              (s, i) =>
                `${i + 1}. **${s.title}** — \`${s.startTime}-${s.endTime} WIB\` *(mulai ${formatDuration(s.startMins - currentMins)} lagi)*\n   ${formatRoomWithLocation(s.room)}`,
            )
            .join("\n\n"),
          inline: false,
        });
      } else if (sessions.length > 0) {
        embed.addFields({
          name: "⏭️ Berikutnya Hari Ini",
          value: "✅ *Semua sesi kuliah/ujian hari ini sudah selesai!*",
          inline: false,
        });
      }

      if (finished.length > 0) {
        embed.addFields({
          name: "✅ Sudah Selesai Hari Ini",
          value: finished.map((s) => `• ~~${s.title}~~ (\`${s.startTime}-${s.endTime}\`)`).join("\n").slice(0, 1024),
          inline: false,
        });
      }

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Jadwal Lengkap di Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/schedule`),
      );

      await reply(context, { embeds: [embed], components: [row] });
    } catch (error) {
      console.error("[Command /sekarang]", error);
      await reply(context, { content: "❌ Gagal memuat status jadwal live.", ephemeral: true });
    }
  },
};

export default command;
