import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, getStringArg, isSlash, reply } from "../../lib/context.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { ensureBotUser } from "../../lib/academic.js";

const command: Command = {
  name: "lapor-bug",
  aliases: ["feedback", "bug"],
  category: "utility",
  description: "Kirim laporan bug, koreksi jadwal, atau usulan fitur ke TaskPanel Admin",
  data: new SlashCommandBuilder()
    .setName("lapor-bug")
    .setDescription("Kirim laporan bug, koreksi jadwal, atau masukan langsung ke Admin Analytics TaskPanel")
    .addStringOption((opt) =>
      opt
        .setName("kategori")
        .setDescription("Kategori laporan")
        .setRequired(true)
        .addChoices(
          { name: "🐛 Laporan Bug / Error", value: "BUG" },
          { name: "📅 Koreksi Jadwal Kuliah/Ujian", value: "JADWAL" },
          { name: "📋 Kendala Tugas", value: "TUGAS" },
          { name: "💡 Usulan Fitur Baru", value: "FEATURE" },
          { name: "💬 Masukan Umum", value: "GENERAL" },
        ),
    )
    .addStringOption((opt) => opt.setName("pesan").setDescription("Jelaskan kendala atau saranmu").setRequired(true)),

  async run(_client, context, args) {
    const author = getAuthor(context);
    const category = isSlash(context) ? context.options.getString("kategori", true) : "GENERAL";
    const message = getStringArg(context, args, "pesan")?.trim();

    if (!message || message.length < 5) {
      await reply(context, { content: "❌ Tulis detail pesan minimal 5 karakter.", ephemeral: true });
      return;
    }

    await deferReply(context, true);

    try {
      const dbUser = await ensureBotUser(author);

      const recent = await prisma.feedback.findFirst({
        where: { authorId: dbUser.id, createdAt: { gte: new Date(Date.now() - 30_000) } },
        select: { id: true },
      });
      if (recent) {
        await reply(context, { content: "⏳ Mohon tunggu 30 detik sebelum mengirim laporan berikutnya.", ephemeral: true });
        return;
      }

      const fb = await prisma.feedback.create({
        data: {
          category,
          message: message.slice(0, 1500),
          authorId: dbUser.id,
          authorName: dbUser.username,
          pageUrl: "discord-bot",
          status: "OPEN",
        },
      });

      const webhookUrl = process.env.DISCORD_WEBHOOK_URL?.trim();
      if (webhookUrl) {
        await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: "FTSDUAENAM Feedback Bot",
            allowed_mentions: { parse: [] },
            embeds: [
              {
                title: `[Feedback Discord] ${category}`,
                description: fb.message,
                color: category === "BUG" ? 0xef4444 : category === "FEATURE" ? 0x8b5cf6 : 0x0ea5e9,
                fields: [{ name: "Pengirim", value: `${author.tag} (${dbUser.prodi || "-"} ${dbUser.kelas || "-"})` }],
                timestamp: new Date().toISOString(),
              },
            ],
          }),
        }).catch(() => {});
      }

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle("✅ Laporan & Masukan Tersimpan!")
        .setColor(BRAND_COLOR)
        .addFields(
          { name: "🏷️ Kategori", value: `\`${fb.category}\``, inline: true },
          { name: "🆔 ID Tiket", value: `\`${fb.id.slice(0, 8)}\``, inline: true },
          { name: "📝 Isi", value: fb.message.slice(0, 500), inline: false },
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      await reply(context, { embeds: [embed], ephemeral: true });
    } catch (error) {
      console.error("[Command /lapor-bug]", error);
      await reply(context, { content: "❌ Gagal menyimpan feedback ke database.", ephemeral: true });
    }
  },
};

export default command;
