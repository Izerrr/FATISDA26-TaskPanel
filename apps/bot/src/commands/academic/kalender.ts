import crypto from "crypto";
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { isMissingTableError, prisma } from "../../lib/prisma.js";
import { ensureBotUser, getProdiLabel } from "../../lib/academic.js";

const command: Command = {
  name: "kalender",
  aliases: ["ics", "calendar"],
  category: "academic",
  description: "Dapatkan tautan feed kalender .ics pribadi untuk Google/Apple Calendar",
  data: new SlashCommandBuilder()
    .setName("kalender")
    .setDescription("Dapatkan link .ics pribadi TaskPanel untuk Google/Apple Calendar")
    .addBooleanOption((opt) =>
      opt
        .setName("regenerate")
        .setDescription("Buat ulang token .ics baru (link lama akan otomatis nonaktif)")
        .setRequired(false),
    ),

  async run(_client, context) {
    if (!isSlash(context)) {
      await reply(context, {
        content: "🔒 Demi keamanan tautan `.ics` pribadimu, gunakan slash command `/kalender` (bukan prefix).",
      });
      return;
    }

    const author = getAuthor(context);
    const shouldRegenerate = Boolean(context.options.getBoolean("regenerate"));

    await deferReply(context, true);

    try {
      const dbUser = await ensureBotUser(author);
      let record = await prisma.calendarFeedToken.findUnique({ where: { userId: dbUser.id } });

      if (!record || shouldRegenerate) {
        const nextToken = crypto.randomBytes(24).toString("hex");
        record = await prisma.calendarFeedToken.upsert({
          where: { userId: dbUser.id },
          create: { userId: dbUser.id, token: nextToken },
          update: { token: nextToken },
        });
      }

      const feedUrl = `${APP_URL}/api/calendar/feed.ics?token=${record.token}`;
      const webcalUrl = feedUrl.replace(/^https?:\/\//i, "webcal://");

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle("🗓️ Sinkronisasi Kalender Pribadi (.ics)")
        .setColor(BRAND_COLOR)
        .setDescription(
          "Salin tautan `.ics` pribadi di bawah ini ke **Google Calendar (From URL)** atau **Apple Calendar** agar jadwal kuliah, ujian UTS/UAS, dan deadline tugas tersinkron otomatis.\n\n" +
            "⚠️ *Tautan bersifat rahasia (berisi token akunmu). Jangan bagikan ke publik! Gunakan `regenerate: true` jika ingin mengganti token.*",
        )
        .addFields(
          { name: "🎓 Profil Filter", value: `${getProdiLabel(dbUser.prodi)}${dbUser.kelas ? ` · Kelas ${dbUser.kelas}` : ""}`, inline: true },
          { name: "🔄 Status Token", value: shouldRegenerate ? "Token baru dibuat" : "Token aktif", inline: true },
          { name: "🔗 URL Feed .ics (HTTPS)", value: `\`\`\`\n${feedUrl}\n\`\`\``, inline: false },
          { name: "📱 URL Webcal", value: `\`${webcalUrl}\``, inline: false },
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Atur di Profil Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/profile`),
        new ButtonBuilder().setLabel("Jadwal Kuliah Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/schedule`),
      );

      await reply(context, { embeds: [embed], components: [row], ephemeral: true });
    } catch (err) {
      if (isMissingTableError(err)) {
        await reply(context, { content: "⚠️ Tabel `CalendarFeedToken` belum tersedia di database.", ephemeral: true });
        return;
      }
      console.error("[Command /kalender]", err);
      await reply(context, { content: "❌ Gagal mengambil token kalender .ics.", ephemeral: true });
    }
  },
};

export default command;
