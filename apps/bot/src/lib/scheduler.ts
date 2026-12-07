import cron from "node-cron";
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, Client, EmbedBuilder, TextChannel } from "discord.js";
import { isMissingTableError, prisma } from "./prisma.js";
import { BRAND_COLOR, FOOTER_TEXT, FOOTER_ICON, APP_URL } from "./constants.js";
import { Kelas, Prodi, TaskStatus } from "../types.js";
import { formatRoomWithLocation } from "./campusBuildings.js";
import { getWibDayBounds } from "./dateParser.js";
import { getActiveSemester, getExamModeConfig } from "./settings.js";
import { matchesAgamaCourse } from "./academic.js";
import { resolveBriefingChannelId } from "./channels.js";
import { getAuthorizedGuildIds, isAuthorizedGuild, resolveMentionRoleId } from "./roles.js";

const DAY_NAMES: Record<number, string> = {
  1: "Senin",
  2: "Selasa",
  3: "Rabu",
  4: "Kamis",
  5: "Jumat",
  6: "Sabtu",
  7: "Minggu",
};

// Cache to prevent duplicate notifications: `${taskId}:${tier}` or `nextclass:${wibDateStr}:...`
const sentAlerts = new Set<string>();
const MAX_SENT_ALERTS = 500;

export function pruneSentAlerts(todayWibDate: string) {
  for (const key of sentAlerts) {
    if (key.startsWith("nextclass:") || key.startsWith("nextexam:")) {
      const keyDate = key.split(":")[1];
      if (keyDate && keyDate !== todayWibDate) {
        sentAlerts.delete(key);
      }
    }
  }
  if (sentAlerts.size > MAX_SENT_ALERTS) {
    for (const key of sentAlerts) {
      if (sentAlerts.size <= 300) break;
      sentAlerts.delete(key);
    }
  }
}

export async function getTargetChannelId(prodi?: string | null, kelas?: string | null): Promise<string | null> {
  return resolveBriefingChannelId(prodi, kelas);
}

export async function getRoleIdToMention(
  prodi?: string | null,
  kelas?: string | null,
  guildId?: string | null,
): Promise<string | null> {
  return resolveMentionRoleId(prodi, kelas, guildId);
}

/**
 * Kirim Morning Briefing (Jadwal kuliah & tugas hari ini)
 */
export interface BriefingResult {
  sent: number;
  skipped: number;
  errors: string[];
}

export async function sendDailyMorningBriefing(client: Client, customTargets?: { prodi: Prodi; kelas: Kelas; channelId?: string; semester?: number }[]): Promise<BriefingResult> {
  console.log("⏰ [Scheduler] Menjalankan Morning Briefing...");

  const result: BriefingResult = {
    sent: 0,
    skipped: 0,
    errors: [],
  };

  // Waktu WIB (aman walaupun timezone OS server adalah UTC)
  const { startUtc: startOfDay, endUtc: endOfToday, wibDate, isoDayOfWeek: currentDay } = getWibDayBounds(0);
  const { endUtc: endOfTomorrow } = getWibDayBounds(1);
  const dayName = DAY_NAMES[currentDay] || "Hari Ini";

  const dateFormatted = wibDate.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  // Ambil semester aktif dinamis dan konfigurasi mode ujian
  const activeSemester = await getActiveSemester();
  const examMode = await getExamModeConfig();

  const defaultTargets: { prodi: Prodi; kelas: Kelas; channelId?: string; semester?: number }[] = [
    { prodi: "INFORMATIKA", kelas: "A", semester: activeSemester },
    { prodi: "INFORMATIKA", kelas: "B", semester: activeSemester },
    { prodi: "INFORMATIKA", kelas: "C", semester: activeSemester },
    { prodi: "INFORMATIKA", kelas: "D", semester: activeSemester },
    { prodi: "SAINS_DATA", kelas: "A", semester: activeSemester },
    { prodi: "SAINS_DATA", kelas: "B", semester: activeSemester },
    { prodi: "INFORMATIKA_PSDKU_KEBUMEN", kelas: "A", semester: activeSemester },
  ];

  const classTargets = customTargets && customTargets.length > 0 ? customTargets : defaultTargets;

  const missingProdis = new Set<string>();
  const defaultGuildId = getAuthorizedGuildIds()[0];
  const defaultGuild = defaultGuildId ? client.guilds.cache.get(defaultGuildId) ?? null : null;

  for (const target of classTargets) {
    try {
      const channelId =
        target.channelId || (await resolveBriefingChannelId(target.prodi, target.kelas, defaultGuildId, defaultGuild));
      if (!channelId) {
        missingProdis.add(target.prodi);
        result.skipped++;
        continue;
      }

      const channel = (await client.channels.fetch(channelId).catch((err) => {
        console.error(`[Scheduler] Gagal fetch channel ${channelId}:`, err);
        return null;
      })) as TextChannel | null;

      if (!channel || !channel.isTextBased() || (channel.guildId && !isAuthorizedGuild(channel.guildId))) {
        console.warn(`[Scheduler] Channel ${channelId} tidak valid atau bukan channel server terotorisasi.`);
        result.skipped++;
        continue;
      }

      const targetSemester = target.semester ?? activeSemester;

      // Ambil jadwal hari ini untuk kelas target (semester dinamis)
      const rawSchedules = await prisma.schedule.findMany({
        where: {
          prodi: target.prodi,
          day: currentDay,
          semester: targetSemester,
          kelas: target.kelas,
        },
        include: { course: true },
        orderBy: { startTime: "asc" },
      });

      // Filter default untuk briefing kelas: matkul reguler + PAI kelas tersebut (tanpa agama lain)
      const filteredRaw = rawSchedules.filter((s) => {
        const norm = s.courseName.toLowerCase();
        if (!norm.includes("agama")) return true;
        return norm.includes("islam");
      });

      // Deduplikasi agar sesi pada jam & ruangan sama tidak muncul berulang
      const uniqueScheduleMap = new Map<string, (typeof rawSchedules)[number]>();
      for (const s of filteredRaw) {
        const key = `${s.day}|${s.startTime}|${s.endTime}|${s.room ?? ""}|${s.courseName.toLowerCase().trim()}`;
        if (!uniqueScheduleMap.has(key) || s.kelas === target.kelas) {
          uniqueScheduleMap.set(key, s);
        }
      }
      const schedules = Array.from(uniqueScheduleMap.values());

      // Ambil tugas kelas yang jatuh tempo hari ini atau besok (rentang WIB tepat)
      // Cek jadwal ujian hari ini untuk kelas target
      const todayExams = await prisma.examSchedule.findMany({
        where: {
          prodi: target.prodi,
          kelas: target.kelas,
          semester: targetSemester,
          date: {
            gte: startOfDay,
            lte: endOfToday,
          },
        },
        orderBy: { startTime: "asc" },
      });

      const fetchTasksDueSoon = async (includeSubtasks: boolean): Promise<Array<{
        id: string;
        title: string;
        dueDate: Date | null;
        course: { code: string; name: string } | null;
        subtasks?: Array<{ isDone: boolean }>;
      }>> => {
        try {
          return await prisma.task.findMany({
            where: {
              scope: "CLASS",
              status: { in: ["TODO", "WAITING", "IN_PROGRESS", "NEED_REVIEW"] as TaskStatus[] },
              prodi: target.prodi,
              OR: [{ kelas: target.kelas }, { kelas: null }],
              dueDate: {
                gte: startOfDay,
                lte: endOfTomorrow,
              },
            },
            include: {
              course: true,
              ...(includeSubtasks ? { subtasks: { select: { isDone: true } } } : {}),
            },
            orderBy: { dueDate: "asc" },
          });
        } catch (err) {
          if (includeSubtasks && isMissingTableError(err)) {
            return fetchTasksDueSoon(false);
          }
          throw err;
        }
      };

      const tasksDueSoon = await fetchTasksDueSoon(true);

      if (schedules.length === 0 && tasksDueSoon.length === 0 && todayExams.length === 0) {
        console.log(`[Scheduler] Tidak ada jadwal atau tugas untuk ${target.prodi} Kelas ${target.kelas}. Lewati.`);
        result.skipped++;
        continue;
      }

      const roleId = await resolveMentionRoleId(target.prodi, target.kelas, channel.guildId, channel.guild);
      const mentionHeader = roleId ? `<@&${roleId}> ` : "";

      const embed = new EmbedBuilder()
        .setColor(BRAND_COLOR)
        .setTitle(`🌅 Morning Briefing: ${dayName}, ${dateFormatted}`)
        .setDescription(
          `Selamat pagi rekan-rekan **${target.prodi} Kelas ${target.kelas}** (Semester ${targetSemester})! Berikut rangkuman perkuliahan dan tugas Anda hari ini:` +
            (examMode.enabled ? `\n\n🎯 **Mode Ujian (${examMode.activeType}) Sedang Aktif** — Cek jadwal ujian dan ruang Anda dengan teliti!` : ""),
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      // Field Jadwal Ujian Hari Ini (Jika ada)
      if (todayExams.length > 0) {
        const examLines = todayExams.map((e, idx) => {
          const roomStr = formatRoomWithLocation(e.room);
          return `**${idx + 1}. [${e.type}] ${e.courseName}**\n   ⏰ \`${e.startTime} - ${e.endTime} WIB\`\n   ${roomStr}`.trim();
        });
        embed.addFields({
          name: `🎯 Jadwal Ujian Hari Ini (${examMode.activeType || "UTS/UAS"})`.slice(0, 250),
          value: examLines.join("\n\n").slice(0, 1020) || "-",
        });
      }

      // Field Jadwal Kuliah Reguler (Hanya tampilkan jika bukan full ujian atau jika ada sesi kuliah)
      if (schedules.length > 0) {
        const scheduleLines = schedules.map((s, idx) => {
          const name = s.course?.name || s.courseName || "Mata Kuliah";
          const roomStr = formatRoomWithLocation(s.room);
          const lecturer = s.lecturer ? `· ${s.lecturer}` : "";
          return `**${idx + 1}. ${name}**\n   ⏰ \`${s.startTime} - ${s.endTime} WIB\`\n   ${roomStr} ${lecturer}`.trim();
        });
        embed.addFields({ name: "📚 Jadwal Kuliah Hari Ini", value: scheduleLines.join("\n\n").slice(0, 1020) || "-" });
      } else if (todayExams.length === 0) {
        embed.addFields({ name: "📚 Jadwal Kuliah Hari Ini", value: "🎉 *Tidak ada jadwal kuliah hari ini. Waktunya istirahat atau nugas!*" });
      }

      // Field Tugas Mendekati Deadline
      if (tasksDueSoon.length > 0) {
        const taskLines = tasksDueSoon.map((t) => {
          const dueStr = t.dueDate
            ? new Date(t.dueDate).toLocaleDateString("id-ID", {
                timeZone: "Asia/Jakarta",
                hour: "2-digit",
                minute: "2-digit",
                day: "numeric",
                month: "short",
              })
            : "-";
          const course = t.course ? `[${t.course.code}] ` : "";
          const subtasks = t.subtasks ?? [];
          const totalSub = subtasks.length;
          const doneSub = totalSub > 0 ? subtasks.filter((s) => s.isDone).length : 0;
          const subTag = totalSub > 0 ? ` · ${doneSub}/${totalSub} subtugas` : "";
          return `📌 **${t.title}**\n   ${course}Tenggat: **${dueStr} WIB**${subTag}`;
        });
        embed.addFields({ name: "⏰ Tugas Mendekati Deadline (Hari Ini / Besok)", value: taskLines.join("\n\n").slice(0, 1020) || "-" });
      }

      const buttons: ButtonBuilder[] = [
        new ButtonBuilder().setLabel("Buka Dashboard").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard`),
        new ButtonBuilder().setLabel("Jadwal Kuliah").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/schedule`),
      ];

      if (todayExams.length > 0 || examMode.enabled) {
        buttons.push(
          new ButtonBuilder().setLabel("Jadwal Ujian").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/schedule/exam`),
        );
      }

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);

      await channel.send({
        content: `${mentionHeader}📢 **Rangkuman Kuliah Hari Ini!**`,
        embeds: [embed],
        components: [row],
        allowedMentions: roleId ? { roles: [roleId] } : { parse: [] },
      });

      console.log(`✅ [Scheduler] Sukses mengirim morning briefing ke ${target.prodi} Kelas ${target.kelas}`);
      result.sent++;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(`❌ [Scheduler] Gagal kirim briefing untuk ${target.prodi} ${target.kelas}:`, err);
      result.errors.push(`${target.prodi} ${target.kelas}: ${errMsg}`);
    }
  }

  if (missingProdis.size > 0) {
    console.log(
      `ℹ️ [Scheduler] ${missingProdis.size} Prodi belum punya Notifier Channel (${Array.from(missingProdis).join(", ")}). Atur via /channel-setup di Discord.`,
    );
  }

  return result;
}

/**
 * Watcher pengingat deadline tugas kelas (H-1 & 6 jam)
 */
export async function checkApproachingDeadlines(client: Client) {
  const now = new Date();

  try {
    const fetchActiveTasks = async (includeSubtasks: boolean): Promise<Array<{
      id: string;
      guildId: string;
      title: string;
      description: string | null;
      prodi: Prodi | null;
      kelas: Kelas | null;
      dueDate: Date | null;
      course: { code: string; name: string } | null;
      subtasks?: Array<{ isDone: boolean }>;
    }>> => {
      try {
        return await prisma.task.findMany({
          where: {
            scope: "CLASS",
            status: { in: ["TODO", "WAITING", "IN_PROGRESS", "NEED_REVIEW"] as TaskStatus[] },
            dueDate: {
              gte: now,
            },
          },
          include: {
            course: true,
            ...(includeSubtasks ? { subtasks: { select: { isDone: true } } } : {}),
          },
        });
      } catch (err) {
        if (includeSubtasks && isMissingTableError(err)) {
          return fetchActiveTasks(false);
        }
        throw err;
      }
    };

    const activeTasks = await fetchActiveTasks(true);

    for (const task of activeTasks) {
      if (!task.dueDate) continue;

      const diffMs = task.dueDate.getTime() - now.getTime();
      const diffHours = diffMs / (1000 * 60 * 60);

      let alertTier: "H-24" | "H-6" | null = null;
      let alertTitle = "";

      if (diffHours <= 6 && diffHours > 0) {
        alertTier = "H-6";
        alertTitle = "🚨 PENGINGAT DEADLINE: Kurang dari 6 Jam!";
      } else if (diffHours <= 24 && diffHours > 20) {
        alertTier = "H-24";
        alertTitle = "⚠️ PENGINGAT DEADLINE: Kurang dari 24 Jam (H-1)!";
      }

      if (!alertTier) continue;

      const alertKey = `${task.id}:${alertTier}`;
      if (sentAlerts.has(alertKey)) continue;

      const taskGuild = isAuthorizedGuild(task.guildId) ? (client.guilds.cache.get(task.guildId) ?? null) : null;
      const targetChannelId = await resolveBriefingChannelId(task.prodi, task.kelas, task.guildId, taskGuild);
      if (!targetChannelId) continue;

      const channel = (await client.channels.fetch(targetChannelId).catch(() => null)) as TextChannel | null;
      if (!channel || !channel.isTextBased() || (channel.guildId && !isAuthorizedGuild(channel.guildId))) continue;

      const roleId = await resolveMentionRoleId(task.prodi, task.kelas, task.guildId, taskGuild);
      const mentionHeader = roleId ? `<@&${roleId}> ` : "";

      const dueFormatted = new Date(task.dueDate).toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        weekday: "long",
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
      });

      const subtasks = task.subtasks ?? [];
      const totalSub = subtasks.length;
      const doneSub = totalSub > 0 ? subtasks.filter((s) => s.isDone).length : 0;

      const embed = new EmbedBuilder()
        .setColor(alertTier === "H-6" ? 0xef4444 : 0xf59e0b)
        .setTitle(alertTitle)
        .setDescription(`Tugas kelas berikut akan segera berakhir masa pengumpulannya:`)
        .addFields(
          { name: "📌 Judul Tugas", value: `**${task.title.slice(0, 240)}**` },
          { name: "📚 Mata Kuliah", value: (task.course ? `${task.course.code} (${task.course.name})` : "Umum").slice(0, 1020) },
          { name: "⏰ Batas Pengumpulan", value: `**${dueFormatted} WIB**` },
          ...(totalSub > 0 ? [{ name: "☑️ Progress Subtugas", value: `${doneSub}/${totalSub} langkah selesai` }] : []),
          ...(task.description ? [{ name: "📝 Catatan", value: task.description.slice(0, 1020) || "-" }] : []),
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      const button = new ButtonBuilder().setLabel("Lihat di TaskPanel").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/tasks`);

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(button);

      await channel.send({
        content: `${mentionHeader}⚠️ Jangan lupa submit tugas ini!`,
        embeds: [embed],
        components: [row],
        allowedMentions: roleId ? { roles: [roleId] } : { parse: [] },
      });

      sentAlerts.add(alertKey);
      console.log(`[Scheduler] Alert ${alertTier} terkirim untuk tugas: ${task.title}`);
    }
  } catch (err) {
    console.error("[Scheduler] Gagal check deadline:", err);
  }
}

let schedulerStarted = false;
let lastNotifPollAt = new Date();

function parseTimeToMinutes(timeStr: string): number | null {
  const m = timeStr.trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (Number.isNaN(h) || Number.isNaN(min)) return null;
  return h * 60 + min;
}

/**
 * Pengingat kelas & ujian 15–35 menit sebelum mulai (TANPA tag/mention role).
 */
export async function checkUpcomingClasses(client: Client) {
  try {
    const shiftedNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const wibDateStr = shiftedNow.toISOString().slice(0, 10);
    pruneSentAlerts(wibDateStr);
    const currentMins = shiftedNow.getUTCHours() * 60 + shiftedNow.getUTCMinutes();
    const { startUtc, endUtc, isoDayOfWeek: currentDay } = getWibDayBounds(0);

    const activeSemester = await getActiveSemester();
    const targets: { prodi: Prodi; kelas: Kelas }[] = [
      { prodi: "INFORMATIKA", kelas: "A" },
      { prodi: "INFORMATIKA", kelas: "B" },
      { prodi: "INFORMATIKA", kelas: "C" },
      { prodi: "INFORMATIKA", kelas: "D" },
      { prodi: "SAINS_DATA", kelas: "A" },
      { prodi: "SAINS_DATA", kelas: "B" },
      { prodi: "INFORMATIKA_PSDKU_KEBUMEN", kelas: "A" },
    ];

    const defaultGuildId = getAuthorizedGuildIds()[0];
    const defaultGuild = defaultGuildId ? client.guilds.cache.get(defaultGuildId) ?? null : null;
    for (const target of targets) {
      const channelId = await resolveBriefingChannelId(target.prodi, target.kelas, defaultGuildId, defaultGuild);
      if (!channelId) continue;

      const channel = (await client.channels.fetch(channelId).catch(() => null)) as TextChannel | null;
      if (!channel || !channel.isTextBased() || (channel.guildId && !isAuthorizedGuild(channel.guildId))) continue;

      const [rawSchedules, todayExams] = await Promise.all([
        prisma.schedule.findMany({
          where: { prodi: target.prodi, kelas: target.kelas, semester: activeSemester, day: currentDay },
          include: { course: true },
        }),
        prisma.examSchedule.findMany({
          where: { prodi: target.prodi, kelas: target.kelas, semester: activeSemester, date: { gte: startUtc, lte: endUtc } },
        }),
      ]);

      const filteredSchedules = rawSchedules.filter((s) => matchesAgamaCourse(s.courseName, "ISLAM"));
      const uniqueMap = new Map<string, (typeof rawSchedules)[number]>();
      for (const s of filteredSchedules) {
        const key = `${s.startTime}|${s.endTime}|${s.room ?? ""}|${s.courseName.toLowerCase().trim()}`;
        if (!uniqueMap.has(key)) uniqueMap.set(key, s);
      }

      for (const s of uniqueMap.values()) {
        const startMins = parseTimeToMinutes(s.startTime);
        if (startMins === null) continue;
        const diff = startMins - currentMins;
        if (diff < 15 || diff > 35) continue;

        const alertKey = `nextclass:${wibDateStr}:${target.prodi}:${target.kelas}:${s.id}`;
        if (sentAlerts.has(alertKey)) continue;

        const courseTitle = s.course?.name || s.courseName;
        const embed = new EmbedBuilder()
          .setColor(BRAND_COLOR)
          .setTitle(`🔔 Kuliah Dimulai ~${diff} Menit Lagi`)
          .setDescription(`Kelas berikutnya untuk **${target.prodi} Kelas ${target.kelas}**:`)
          .addFields(
            { name: "📖 Mata Kuliah", value: `**${courseTitle}**`, inline: false },
            { name: "⏰ Waktu", value: `\`${s.startTime} - ${s.endTime} WIB\``, inline: true },
            { name: "📍 Lokasi", value: formatRoomWithLocation(s.room), inline: false },
            ...(s.lecturer ? [{ name: "👨‍🏫 Dosen", value: s.lecturer, inline: true }] : []),
          )
          .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
          .setTimestamp();

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setLabel("Buka Jadwal Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/schedule`),
        );

        await channel.send({ embeds: [embed], components: [row] }).catch(() => {});
        sentAlerts.add(alertKey);
      }

      for (const e of todayExams.filter((x) => matchesAgamaCourse(x.courseName, "ISLAM"))) {
        const startMins = parseTimeToMinutes(e.startTime);
        if (startMins === null) continue;
        const diff = startMins - currentMins;
        if (diff < 15 || diff > 35) continue;

        const alertKey = `nextexam:${wibDateStr}:${e.id}`;
        if (sentAlerts.has(alertKey)) continue;

        const embed = new EmbedBuilder()
          .setColor(0xf59e0b)
          .setTitle(`🎯 Ujian ${e.type} Dimulai ~${diff} Menit Lagi`)
          .setDescription(`Persiapkan diri untuk sesi ujian **${target.prodi} Kelas ${target.kelas}**:`)
          .addFields(
            { name: "📖 Mata Kuliah", value: `**${e.courseName}**`, inline: false },
            { name: "⏰ Waktu", value: `\`${e.startTime} - ${e.endTime} WIB\``, inline: true },
            { name: "📍 Ruangan", value: formatRoomWithLocation(e.room), inline: false },
          )
          .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
          .setTimestamp();

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setLabel("Jadwal Ujian Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/schedule/exam`),
        );

        await channel.send({ embeds: [embed], components: [row] }).catch(() => {});
        sentAlerts.add(alertKey);
      }
    }
  } catch (err) {
    console.error("[Scheduler Next-Class Error]", err);
  }
}

/**
 * Meneruskan notifikasi Web baru (TASK_COMMENT, DISCUSSION_REPLY, GROUP_INVITE, VAULT_APPROVED) ke DM Discord.
 */
export async function relayPendingNotifications(client: Client) {
  try {
    const notifications = await prisma.notification.findMany({
      where: {
        isRead: false,
        createdAt: { gt: lastNotifPollAt },
        user: { discordId: { not: null } },
      },
      include: {
        user: { select: { discordId: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 25,
    });

    if (notifications.length === 0) return;
    lastNotifPollAt = notifications[notifications.length - 1].createdAt;

    const discordIds = Array.from(
      new Set(notifications.map((n) => n.user.discordId).filter((id): id is string => Boolean(id))),
    );
    const optOutRows = await prisma.systemSetting.findMany({
      where: { key: { in: discordIds.map((id) => `bot_dm_optout:${id}`) } },
      select: { key: true, value: true },
    });
    const optedOut = new Set(
      optOutRows.filter((r) => r.value === "true").map((r) => r.key.replace("bot_dm_optout:", "")),
    );

    for (const notif of notifications) {
      const discordId = notif.user.discordId;
      if (!discordId || optedOut.has(discordId) || sentAlerts.has(`notif:${notif.id}`)) continue;
      sentAlerts.add(`notif:${notif.id}`);

      const discordUser = await client.users.fetch(discordId).catch(() => null);
      if (!discordUser) continue;

      const embed = new EmbedBuilder()
        .setColor(BRAND_COLOR)
        .setTitle(`🔔 ${notif.title}`.slice(0, 250))
        .setDescription(notif.body.slice(0, 1000))
        .setFooter({ text: `${FOOTER_TEXT} | Matikan DM dengan /notifikasi dm:off`, iconURL: FOOTER_ICON })
        .setTimestamp(notif.createdAt);

      const targetUrl = `${APP_URL}${notif.href?.startsWith("/") ? notif.href : "/dashboard"}`;
      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Buka di TaskPanel Web").setStyle(ButtonStyle.Link).setURL(targetUrl),
      );

      await discordUser.send({ embeds: [embed], components: [row] }).catch(() => {});
    }
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.error("[Scheduler Notif Relay Error]", err);
    }
  }
}

/**
 * Inisialisasi seluruh cron jobs
 */
export function startScheduler(client: Client) {
  if (schedulerStarted) return;
  schedulerStarted = true;
  console.log("⏰ [Scheduler] Memulai Background Scheduler (Timezone: Asia/Jakarta)...");

  // 1. Morning Briefing setiap hari jam 07:00 WIB (dapat dikonfigurasi via SCHEDULE_BRIEFING_CRON)
  const briefingCron = process.env.SCHEDULE_BRIEFING_CRON?.trim() || "0 7 * * *";
  console.log(`⏰ [Scheduler] Memasang Morning Briefing cron: "${briefingCron}" (Asia/Jakarta)...`);

  cron.schedule(
    briefingCron,
    async () => {
      console.log(`⏰ [Scheduler] Trigger cron morning briefing (${briefingCron})...`);
      await sendDailyMorningBriefing(client);
    },
    {
      timezone: "Asia/Jakarta",
    },
  );

  // 2. Deadline Watcher setiap 30 menit
  cron.schedule(
    "*/30 * * * *",
    async () => {
      await checkApproachingDeadlines(client);
    },
    {
      timezone: "Asia/Jakarta",
    },
  );

  // 3. Next-Class & Exam Alert setiap 5 menit (tanpa mention/tag role)
  cron.schedule(
    "*/5 * * * *",
    async () => {
      await checkUpcomingClasses(client);
    },
    {
      timezone: "Asia/Jakarta",
    },
  );

  // 4. Web Notification -> Discord DM Relay setiap 2 menit
  cron.schedule(
    "*/2 * * * *",
    async () => {
      await relayPendingNotifications(client);
    },
    {
      timezone: "Asia/Jakarta",
    },
  );

  // Run initial check on startup
  setTimeout(() => {
    checkApproachingDeadlines(client);
    checkUpcomingClasses(client);
  }, 10000);
}
