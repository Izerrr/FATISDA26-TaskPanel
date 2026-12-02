import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command, Kelas, Prodi, TaskStatus } from "../../types.js";
import { deferReply, isSlash, reply } from "../../lib/context.js";
import { BRAND_COLOR, FOOTER_TEXT, FOOTER_ICON, APP_URL } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { resolveCampusBuilding } from "../../lib/campusBuildings.js";
import { getActiveSemester, getExamModeConfig } from "../../lib/settings.js";
import { findBotUser, getProdiLabel, matchesAgamaCourse } from "../../lib/academic.js";

const DAY_NAMES: Record<number, string> = {
  1: "Senin",
  2: "Selasa",
  3: "Rabu",
  4: "Kamis",
  5: "Jumat",
  6: "Sabtu",
  7: "Minggu",
};

const NUMBER_EMOJIS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣"];

function formatDotTime(time: string): string {
  return time.trim().replace(":", ".");
}

type BroadcastTone = "casual_en" | "formal_id" | "concise";

const command: Command = {
  name: "broadcast",
  aliases: ["wa", "reminder-wa"],
  category: "academic",
  description: "Buat template reminder perkuliahan WhatsApp yang siap salin",
  data: new SlashCommandBuilder()
    .setName("broadcast")
    .setDescription("Buat template reminder perkuliahan WhatsApp sesuai format TaskPanel Web")
    .addStringOption((opt) =>
      opt
        .setName("hari")
        .setDescription("Pilih target hari reminder (default: Besok)")
        .setRequired(false)
        .addChoices(
          { name: "Besok (Default)", value: "TOMORROW" },
          { name: "Hari Ini", value: "TODAY" },
          { name: "Senin", value: "1" },
          { name: "Selasa", value: "2" },
          { name: "Rabu", value: "3" },
          { name: "Kamis", value: "4" },
          { name: "Jumat", value: "5" },
        ),
    )
    .addStringOption((opt) =>
      opt
        .setName("kelas")
        .setDescription("Filter kelas (A/B/C/D/E, default: profil Anda)")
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
        .setDescription("Program studi target (default: profil Anda)")
        .setRequired(false)
        .addChoices(
          { name: "Informatika (Solo)", value: "INFORMATIKA" },
          { name: "Sains Data", value: "SAINS_DATA" },
          { name: "Informatika PSDKU Kebumen", value: "INFORMATIKA_PSDKU_KEBUMEN" },
        ),
    )
    .addStringOption((opt) =>
      opt
        .setName("gaya")
        .setDescription("Gaya bahasa template WhatsApp")
        .setRequired(false)
        .addChoices(
          { name: "Casual English (Default PJ)", value: "casual_en" },
          { name: "Formal Bahasa Indonesia", value: "formal_id" },
          { name: "Super Ringkas", value: "concise" },
        ),
    )
    .addStringOption((opt) =>
      opt
        .setName("agama")
        .setDescription("Filter matkul Agama (default: Islam)")
        .setRequired(false)
        .addChoices(
          { name: "Islam (Default)", value: "ISLAM" },
          { name: "Kristen", value: "KRISTEN" },
          { name: "Katolik", value: "KATOLIK" },
          { name: "Hindu", value: "HINDU" },
          { name: "Buddha", value: "BUDDHA" },
          { name: "Konghucu", value: "KONGHUCU" },
          { name: "Semua Agama", value: "SEMUA" },
        ),
    )
    .addStringOption((opt) =>
      opt.setName("catatan").setDescription("Catatan tambahan PJ / Pengurus kelas").setRequired(false),
    ),

  async run(_client, context, args) {
    const authorId = isSlash(context) ? context.user.id : context.author.id;

    const hariOpt = isSlash(context) ? (context.options.getString("hari") ?? "TOMORROW") : args[0]?.toUpperCase() || "TOMORROW";
    const kelasOpt = isSlash(context) ? (context.options.getString("kelas") as Kelas | null) : (args[1]?.toUpperCase() as Kelas | null);
    const prodiOpt = isSlash(context) ? (context.options.getString("prodi") as Prodi | null) : null;
    const toneOpt = (isSlash(context) ? (context.options.getString("gaya") as BroadcastTone | null) : null) ?? "casual_en";
    const agamaOpt = isSlash(context) ? context.options.getString("agama") : null;
    const noteOpt = isSlash(context) ? context.options.getString("catatan") : args.slice(2).join(" ");

    await deferReply(context);

    try {
      const dbUser = await findBotUser(authorId);
      const targetProdi: Prodi = prodiOpt || dbUser?.prodi || "INFORMATIKA";
      const targetKelas: Kelas = (kelasOpt || dbUser?.kelas || "B") as Kelas;
      const targetSemester = await getActiveSemester(dbUser?.semester);
      const examMode = await getExamModeConfig();

      const WIB_MS = 7 * 60 * 60 * 1000;
      const nowWib = new Date(Date.now() + WIB_MS);
      const currentJsDay = nowWib.getUTCDay();

      let targetDayNumber = 1;
      const targetWib = new Date(nowWib);
      let isToday = false;
      let isTomorrow = true;

      if (hariOpt === "TODAY") {
        isToday = true;
        isTomorrow = false;
        targetDayNumber = currentJsDay === 0 ? 7 : currentJsDay;
      } else if (hariOpt === "TOMORROW") {
        isToday = false;
        isTomorrow = true;
        const tomorrowJsDay = (currentJsDay + 1) % 7;
        targetDayNumber = tomorrowJsDay === 0 ? 7 : tomorrowJsDay;
        targetWib.setUTCDate(targetWib.getUTCDate() + 1);
      } else {
        const parsed = parseInt(hariOpt, 10);
        if (!isNaN(parsed) && parsed >= 1 && parsed <= 7) {
          targetDayNumber = parsed;
          const currentIso = currentJsDay === 0 ? 7 : currentJsDay;
          const tomorrowIso = currentIso === 7 ? 1 : currentIso + 1;
          isToday = targetDayNumber === currentIso;
          isTomorrow = targetDayNumber === tomorrowIso;
          const diffDays = (targetDayNumber - currentIso + 7) % 7;
          targetWib.setUTCDate(targetWib.getUTCDate() + diffDays);
        }
      }

      const dayName = DAY_NAMES[targetDayNumber] || "Hari Ini";
      const dateFormatted = new Date(
        Date.UTC(targetWib.getUTCFullYear(), targetWib.getUTCMonth(), targetWib.getUTCDate(), 12, 0, 0),
      ).toLocaleDateString("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "long",
        year: "numeric",
      });

      const y = targetWib.getUTCFullYear();
      const m = targetWib.getUTCMonth();
      const d = targetWib.getUTCDate();
      const dbStartDate = new Date(Date.UTC(y, m, d, 0, 0, 0, 0) - WIB_MS);
      const dbEndDate = new Date(Date.UTC(y, m, d, 23, 59, 59, 999) - WIB_MS);

      const [rawSchedules, rawExams, tasksDueSoon] = await Promise.all([
        prisma.schedule.findMany({
          where: { prodi: targetProdi, day: targetDayNumber, semester: targetSemester, kelas: targetKelas },
          include: { course: true },
          orderBy: { startTime: "asc" },
        }),
        prisma.examSchedule.findMany({
          where: { prodi: targetProdi, kelas: targetKelas, semester: targetSemester, date: { gte: dbStartDate, lte: dbEndDate } },
          orderBy: { startTime: "asc" },
        }),
        prisma.task.findMany({
          where: {
            scope: "CLASS",
            status: { in: ["TODO", "WAITING", "IN_PROGRESS", "NEED_REVIEW"] as TaskStatus[] },
            prodi: targetProdi,
            OR: [{ kelas: targetKelas }, { kelas: null }],
            dueDate: { gte: dbStartDate, lte: new Date(dbEndDate.getTime() + 24 * 3600_000) },
          },
          include: { course: true },
          orderBy: { dueDate: "asc" },
          take: 5,
        }),
      ]);

      const filteredSchedules = rawSchedules.filter((s) => matchesAgamaCourse(s.courseName, agamaOpt));
      const uniqueScheduleMap = new Map<string, (typeof rawSchedules)[number]>();
      for (const s of filteredSchedules) {
        const key = `${s.startTime}|${s.endTime}|${s.room ?? ""}|${s.courseName.toLowerCase().trim()}`;
        if (!uniqueScheduleMap.has(key)) uniqueScheduleMap.set(key, s);
      }
      const schedules = Array.from(uniqueScheduleMap.values());
      const exams = rawExams.filter((e) => matchesAgamaCourse(e.courseName, agamaOpt));

      const lines: string[] = [];

      if (toneOpt === "concise") {
        const tagWhen = isToday ? "HARI INI" : isTomorrow ? "BESOK" : `${dayName.toUpperCase()} (${dateFormatted})`;
        lines.push(`*[REMINDER KULIAH KELAS ${targetKelas} - ${tagWhen}]*`);
        lines.push("");
      } else if (toneOpt === "formal_id") {
        lines.push(`Halo rekan-rekan *Kelas ${targetKelas}*! 👋🏻`);
        lines.push("");
        lines.push(`Sekadar mengingatkan jadwal kegiatan perkuliahan untuk *${dayName}, ${dateFormatted}*:`);
        lines.push("");
      } else {
        lines.push(`*Hello, Members of Class ${targetKelas}!* 👋🏻`);
        lines.push("");
        lines.push(
          isToday
            ? "How are u today? Hope you're doing well and ready for today's class! ✨"
            : `How are u today? Hope you're doing well and ready for ${isTomorrow ? "tomorrow" : `${dayName}, ${dateFormatted}`}! ✨`,
        );
        lines.push("");
        lines.push(
          isToday
            ? `Just a little reminder, today (*${dayName}, ${dateFormatted}*) we have:`
            : `Just a little reminder, ${isTomorrow ? "tomorrow" : `on *${dayName}, ${dateFormatted}*`} we have:`,
        );
        lines.push("");
      }

      if (exams.length > 0) {
        lines.push(`🎯 *JADWAL UJIAN (${exams[0]?.type || "UTS/UAS"}):*`);
        exams.forEach((e, idx) => {
          const badge = NUMBER_EMOJIS[idx] ?? `${idx + 1}.`;
          const bInfo = resolveCampusBuilding(e.room);
          const roomHint = bInfo?.code !== "CAMPUS" && bInfo?.name ? `${e.room} (${bInfo.name})` : e.room;
          lines.push(`${badge} 📚 *${e.courseName}*`);
          lines.push(`⏰ ${formatDotTime(e.startTime)} - ${formatDotTime(e.endTime)} WIB`);
          lines.push(`📍 ${roomHint || "TBA"}`);
          if (idx < exams.length - 1) lines.push("");
        });
        lines.push("");
      }

      if (schedules.length > 0) {
        if (exams.length > 0) lines.push(`📚 *Jadwal Kuliah Reguler:*`);
        schedules.forEach((s, idx) => {
          const badge = NUMBER_EMOJIS[idx] ?? `${idx + 1}.`;
          const courseName = s.course?.name || s.courseName;
          const bInfo = resolveCampusBuilding(s.room);
          const roomStr = s.room || "TBA";
          const roomHint = bInfo?.code !== "CAMPUS" && bInfo?.name && !roomStr.toLowerCase().includes(bInfo.name.toLowerCase())
            ? `${roomStr} (${bInfo.name})`
            : roomStr;
          lines.push(`${badge} 📚 *${courseName}*`);
          lines.push(`⏰ ${formatDotTime(s.startTime)} - ${formatDotTime(s.endTime)} WIB`);
          lines.push(`📍 ${roomHint}`);
          if (s.lecturer) lines.push(`👨‍🏫 ${s.lecturer}`);
          if (idx < schedules.length - 1) lines.push("");
        });
        lines.push("");
      } else if (exams.length === 0) {
        lines.push(`🎉 *Tidak ada jadwal perkuliahan pada hari ini.*`);
        lines.push("");
      }

      if (tasksDueSoon.length > 0) {
        lines.push(toneOpt === "casual_en" ? `📝 *Task Reminder:*` : `📌 *Pengingat Tugas:*`);
        tasksDueSoon.forEach((t) => {
          const courseCode = t.course?.code ? `[${t.course.code}] ` : "";
          const dueStr = t.dueDate
            ? new Date(t.dueDate).toLocaleDateString("id-ID", {
                timeZone: "Asia/Jakarta",
                hour: "2-digit",
                minute: "2-digit",
                day: "numeric",
                month: "short",
              })
            : "-";
          lines.push(`• *${courseCode}${t.title}* (Tenggat: ${dueStr} WIB)`);
        });
        lines.push("");
      }

      if (noteOpt && noteOpt.trim()) {
        lines.push(`📢 *Catatan PJ / Pengurus:*`);
        lines.push(noteOpt.trim());
        lines.push("");
      }

      if (examMode.enabled && exams.length === 0) {
        lines.push(`🎯 _Mode Ujian (${examMode.activeType}) sedang aktif di TaskPanel._`);
        lines.push("");
      }

      if (toneOpt === "formal_id") {
        lines.push(`Jangan lupa menyiapkan materi dan keperluan perkuliahan ya. Semangat! ✨`);
      } else if (toneOpt === "casual_en") {
        lines.push(`Don't forget to prepare everything you need, okay? 📖✨`);
        lines.push(isToday ? `See you in class, everyone! 👋` : `See you tomorrow, everyone! 👋`);
      }

      const whatsappText = lines.join("\n").trim();
      const encodedWaUrl = `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;

      const buttons: ButtonBuilder[] = [];
      // Discord ButtonBuilder mewajibkan URL <= 512 karakter; hanya tampilkan link langsung bila muat.
      const fitsWaUrl = encodedWaUrl.length <= 512;
      if (fitsWaUrl) {
        buttons.push(
          new ButtonBuilder().setLabel("Kirim ke WhatsApp").setStyle(ButtonStyle.Link).setURL(encodedWaUrl),
        );
      }
      buttons.push(
        new ButtonBuilder()
          .setLabel(fitsWaUrl ? "Buka Jadwal Web" : "Smart Broadcast Web")
          .setStyle(ButtonStyle.Link)
          .setURL(`${APP_URL}/dashboard/schedule`),
      );

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);

      const headerNote = fitsWaUrl
        ? `Klik tombol **Kirim ke WhatsApp** di bawah atau salin teks berikut:`
        : `Salin template lengkap di bawah ini ke WhatsApp *(jadwal lengkap terlalu panjang untuk URL tombol Discord >512 karakter)*:`;

      const safeText = whatsappText.replace(/```/g, "'''");
      const embedBody = safeText.length > 3800 ? `${safeText.slice(0, 3780)}\n...[terpotong]...` : safeText;

      const embed = new EmbedBuilder()
        .setColor(BRAND_COLOR)
        .setTitle(`💬 Broadcast WhatsApp — ${getProdiLabel(targetProdi)} Kelas ${targetKelas} (${dayName}, ${dateFormatted})`)
        .setDescription(`${headerNote}\n\n\`\`\`text\n${embedBody}\n\`\`\``)
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      await reply(context, { embeds: [embed], components: [row] });
    } catch (error) {
      console.error("[Command /broadcast]", error);
      await reply(context, {
        content: "❌ Terjadi kesalahan saat membuat template reminder WhatsApp.",
        ephemeral: true,
      });
    }
  },
};

export default command;
