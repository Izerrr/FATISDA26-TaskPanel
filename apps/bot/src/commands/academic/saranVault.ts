import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { isMissingTableError, prisma } from "../../lib/prisma.js";
import { ensureBotUser, normalizeSafeHttpUrl } from "../../lib/academic.js";

const command: Command = {
  name: "saran-vault",
  aliases: ["usulan-materi"],
  category: "academic",
  description: "Usulkan link Google Drive, modul, atau silabus ke antrean moderasi Course Vault",
  data: new SlashCommandBuilder()
    .setName("saran-vault")
    .setDescription("Usulkan tautan materi baru ke Course Vault untuk ditinjau PJ/Admin")
    .addStringOption((opt) => opt.setName("matkul").setDescription("Nama atau kode mata kuliah").setRequired(true))
    .addStringOption((opt) => opt.setName("judul").setDescription("Judul materi (contoh: Slide Pertemuan 5)").setRequired(true))
    .addStringOption((opt) => opt.setName("url").setDescription("Link HTTP/HTTPS (Google Drive, PDF, GitHub, dll)").setRequired(true))
    .addStringOption((opt) =>
      opt
        .setName("tipe")
        .setDescription("Jenis materi")
        .setRequired(false)
        .addChoices(
          { name: "Google Drive", value: "DRIVE" },
          { name: "Modul / Lab", value: "MODUL" },
          { name: "Silabus / RPS", value: "SILABUS" },
          { name: "Lainnya", value: "OTHER" },
        ),
    )
    .addStringOption((opt) => opt.setName("catatan").setDescription("Catatan singkat materi (opsional)").setRequired(false)),

  async run(_client, context) {
    if (!isSlash(context)) {
      await reply(context, { content: "ℹ️ Gunakan slash command `/saran-vault` untuk mengirim usulan materi.", ephemeral: true });
      return;
    }

    const author = getAuthor(context);
    const matkulInput = context.options.getString("matkul", true).trim();
    const title = context.options.getString("judul", true).trim();
    const rawUrl = context.options.getString("url", true).trim();
    const type = context.options.getString("tipe") ?? "OTHER";
    const description = context.options.getString("catatan")?.trim().slice(0, 300) || null;

    if (title.length < 3) {
      await reply(context, { content: "❌ Judul materi minimal 3 karakter.", ephemeral: true });
      return;
    }

    const safeUrl = normalizeSafeHttpUrl(rawUrl);
    if (!safeUrl) {
      await reply(context, { content: "❌ URL tidak valid. Pastikan memakai format `http://` atau `https://`.", ephemeral: true });
      return;
    }

    await deferReply(context, true);

    try {
      const dbUser = await ensureBotUser(author);
      const targetProdi = dbUser.prodi ?? "INFORMATIKA";

      const recent = await prisma.vaultSuggestion.findFirst({
        where: { authorId: dbUser.id, createdAt: { gte: new Date(Date.now() - 10_000) } },
        select: { id: true },
      });
      if (recent) {
        await reply(context, { content: "⏳ Mohon tunggu 10 detik sebelum mengirim usulan berikutnya.", ephemeral: true });
        return;
      }

      const matchedCourse = await prisma.course.findFirst({
        where: {
          prodi: targetProdi,
          OR: [
            { code: { equals: matkulInput, mode: "insensitive" } },
            { name: { contains: matkulInput, mode: "insensitive" } },
          ],
        },
        select: { id: true, name: true },
      });

      const suggestion = await prisma.vaultSuggestion.create({
        data: {
          courseId: matchedCourse?.id ?? null,
          courseName: matchedCourse?.name ?? matkulInput,
          prodi: targetProdi,
          kelas: dbUser.kelas ?? null,
          title: title.slice(0, 120),
          url: safeUrl,
          type,
          description,
          authorId: dbUser.id,
          status: "PENDING",
        },
      });

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle("📩 Usulan Materi Course Vault Terkirim!")
        .setColor(BRAND_COLOR)
        .setDescription("Usulanmu masuk ke antrean **PENDING** dan siap ditinjau oleh PJ Matkul / Admin di Web Vault CMS.")
        .addFields(
          { name: "📚 Mata Kuliah", value: suggestion.courseName, inline: true },
          { name: "🏷️ Jenis", value: suggestion.type, inline: true },
          { name: "📌 Judul", value: suggestion.title, inline: false },
          { name: "🔗 Tautan", value: suggestion.url, inline: false },
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Buka Course Vault Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/courses`),
      );

      await reply(context, { embeds: [embed], components: [row], ephemeral: true });
    } catch (err) {
      if (isMissingTableError(err)) {
        await reply(context, { content: "⚠️ Tabel `VaultSuggestion` belum tersedia di database.", ephemeral: true });
        return;
      }
      console.error("[Command /saran-vault]", err);
      await reply(context, { content: "❌ Gagal mengirim usulan materi.", ephemeral: true });
    }
  },
};

export default command;
