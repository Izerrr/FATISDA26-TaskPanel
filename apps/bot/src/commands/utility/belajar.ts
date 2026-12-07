import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { getAuthor, isSlash, reply, sendChannel } from "../../lib/context.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";

interface StudySession {
  userId: string;
  topic: string;
  focusMinutes: number;
  breakMinutes: number;
  phase: "FOCUS" | "BREAK";
  endsAt: number;
  timer: NodeJS.Timeout;
}

const activeSessions = new Map<string, StudySession>();
const MAX_STUDY_SESSIONS = 200;

function clearStudySession(userId: string): boolean {
  const existing = activeSessions.get(userId);
  if (!existing) return false;
  clearTimeout(existing.timer);
  activeSessions.delete(userId);
  return true;
}

const command: Command = {
  name: "belajar",
  aliases: ["pomodoro", "study", "focus"],
  category: "utility",
  description: "Timer fokus Pomodoro untuk sesi belajar atau nugas mandiri",
  data: new SlashCommandBuilder()
    .setName("belajar")
    .setDescription("Timer fokus Pomodoro (fokus -> istirahat) untuk menemani nugas/belajar UTS-UAS")
    .addSubcommand((sub) =>
      sub
        .setName("start")
        .setDescription("Mulai sesi timer fokus Pomodoro")
        .addIntegerOption((opt) =>
          opt.setName("fokus").setDescription("Durasi fokus dalam menit (default 25)").setRequired(false).setMinValue(1).setMaxValue(120),
        )
        .addIntegerOption((opt) =>
          opt.setName("istirahat").setDescription("Durasi istirahat dalam menit (default 5)").setRequired(false).setMinValue(1).setMaxValue(45),
        )
        .addStringOption((opt) =>
          opt.setName("topik").setDescription("Materi atau tugas yang sedang dikerjakan").setRequired(false),
        ),
    )
    .addSubcommand((sub) => sub.setName("status").setDescription("Cek sisa waktu sesi belajar kamu saat ini"))
    .addSubcommand((sub) => sub.setName("stop").setDescription("Hentikan timer belajar yang sedang berjalan")),

  async run(_client, context) {
    const author = getAuthor(context);
    const sub = isSlash(context) ? context.options.getSubcommand() : "status";

    if (sub === "stop") {
      const stopped = clearStudySession(author.id);
      await reply(context, {
        content: stopped
          ? "🛑 Sesi Pomodoro dihentikan. Kerja bagus hari ini!"
          : "ℹ️ Kamu belum memiliki timer belajar yang aktif.",
        ephemeral: true,
      });
      return;
    }

    if (sub === "status") {
      const session = activeSessions.get(author.id);
      if (!session) {
        await reply(context, {
          content: "ℹ️ Belum ada sesi `/belajar` aktif. Mulai dengan `/belajar start fokus:25 istirahat:5`!",
          ephemeral: true,
        });
        return;
      }

      const remainingSec = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
      const min = Math.floor(remainingSec / 60);
      const sec = remainingSec % 60;
      await reply(context, {
        content: `⏱️ Sesi **${session.phase === "FOCUS" ? "Fokus" : "Istirahat"}** (${session.topic}) — sisa **${min}m ${sec}s** (<t:${Math.floor(session.endsAt / 1000)}:R>).`,
        ephemeral: true,
      });
      return;
    }

    const focusMinutes = isSlash(context) ? (context.options.getInteger("fokus") ?? 25) : 25;
    const breakMinutes = isSlash(context) ? (context.options.getInteger("istirahat") ?? 5) : 5;
    const topic = ((isSlash(context) ? context.options.getString("topik")?.trim() : null) || "Belajar & Nugas FTSDUAENAM").slice(0, 100);

    clearStudySession(author.id);

    if (activeSessions.size >= MAX_STUDY_SESSIONS) {
      await reply(context, {
        content: "⏳ Antrean timer belajar sedang penuh. Coba lagi nanti.",
        ephemeral: true,
      });
      return;
    }

    const channel = context.channel;
    const endsAt = Date.now() + focusMinutes * 60_000;

    const timer = setTimeout(async () => {
      const breakEndsAt = Date.now() + breakMinutes * 60_000;
      if (channel?.isSendable()) {
        await channel
          .send({
            content: `☕ <@${author.id}> Sesi fokus **${focusMinutes} menit** (*${topic}*) selesai! Waktunya istirahat **${breakMinutes} menit** (berakhir <t:${Math.floor(breakEndsAt / 1000)}:R>).`,
            allowedMentions: { users: [author.id] },
          })
          .catch(() => {});
      }

      const breakTimer = setTimeout(async () => {
        activeSessions.delete(author.id);
        if (channel?.isSendable()) {
          await channel
            .send({
              content: `🔔 <@${author.id}> Waktu istirahat selesai! Siap lanjut sesi fokus berikutnya dengan \`/belajar start\`?`,
              allowedMentions: { users: [author.id] },
            })
            .catch(() => {});
        }
      }, breakMinutes * 60_000);
      breakTimer.unref?.();

      activeSessions.set(author.id, {
        userId: author.id,
        topic,
        focusMinutes,
        breakMinutes,
        phase: "BREAK",
        endsAt: breakEndsAt,
        timer: breakTimer,
      });
    }, focusMinutes * 60_000);
    timer.unref?.();

    activeSessions.set(author.id, {
      userId: author.id,
      topic,
      focusMinutes,
      breakMinutes,
      phase: "FOCUS",
      endsAt,
      timer,
    });

    const embed = new EmbedBuilder()
      .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
      .setTitle("🍅 Sesi Fokus Pomodoro Dimulai!")
      .setColor(BRAND_COLOR)
      .addFields(
        { name: "📚 Topik", value: topic, inline: false },
        { name: "⏱️ Fokus", value: `${focusMinutes} menit`, inline: true },
        { name: "☕ Istirahat", value: `${breakMinutes} menit`, inline: true },
        { name: "🔔 Selesai Fokus", value: `<t:${Math.floor(endsAt / 1000)}:R>`, inline: true },
      )
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
      .setTimestamp();

    await reply(context, { embeds: [embed] });
  },
};

export default command;
