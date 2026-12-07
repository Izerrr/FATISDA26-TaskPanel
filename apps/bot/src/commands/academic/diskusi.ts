import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { ensureBotUser, findBotUser } from "../../lib/academic.js";

const command: Command = {
  name: "diskusi",
  aliases: ["forum", "qa"],
  category: "academic",
  description: "Forum tanya jawab mata kuliah yang tersinkron dengan TaskPanel Web",
  data: new SlashCommandBuilder()
    .setName("diskusi")
    .setDescription("Forum tanya jawab mata kuliah (sinkron dengan /dashboard/discussions)")
    .addSubcommand((sub) =>
      sub
        .setName("list")
        .setDescription("Lihat pertanyaan diskusi terbaru")
        .addStringOption((opt) => opt.setName("matkul").setDescription("Filter nama matkul").setRequired(false)),
    )
    .addSubcommand((sub) =>
      sub
        .setName("tanya")
        .setDescription("Buat topik pertanyaan baru ke forum matkul web")
        .addStringOption((opt) => opt.setName("matkul").setDescription("Nama atau kode mata kuliah").setRequired(true))
        .addStringOption((opt) => opt.setName("judul").setDescription("Judul pertanyaan").setRequired(true))
        .addStringOption((opt) => opt.setName("isi").setDescription("Detail pertanyaan kamu").setRequired(true))
        .addBooleanOption((opt) =>
          opt.setName("buat_thread").setDescription("Buka Discord Thread untuk bahas bareng di channel ini").setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("jawab")
        .setDescription("Kirim jawaban untuk topik diskusi")
        .addStringOption((opt) => opt.setName("id").setDescription("Kode ID diskusi (8 karakter awal)").setRequired(true))
        .addStringOption((opt) => opt.setName("isi").setDescription("Jawaban / penjelasan kamu").setRequired(true)),
    ),

  async run(_client, context) {
    if (!isSlash(context)) {
      await reply(context, { content: "ℹ️ Gunakan slash command `/diskusi list|tanya|jawab`.", ephemeral: true });
      return;
    }

    const sub = context.options.getSubcommand();
    const author = getAuthor(context);

    await deferReply(context);

    try {
      if (sub === "list") {
        const matkul = context.options.getString("matkul")?.trim();
        const dbUser = await findBotUser(author.id);

        const discussions = await prisma.courseDiscussion.findMany({
          where: {
            ...(dbUser?.prodi
              ? {
                  OR: [
                    { prodi: dbUser.prodi, kelas: dbUser.kelas },
                    { prodi: dbUser.prodi, kelas: null },
                    { prodi: null, kelas: null },
                  ],
                }
              : {}),
            ...(matkul ? { courseName: { contains: matkul, mode: "insensitive" } } : {}),
          },
          include: {
            author: { select: { username: true, name: true } },
            _count: { select: { replies: true } },
          },
          orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
          take: 8,
        });

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setLabel("Buka Forum Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/discussions`),
        );

        if (discussions.length === 0) {
          await reply(context, {
            content: "💬 Belum ada topik diskusi yang sesuai. Mulai diskusi baru lewat `/diskusi tanya`!",
            components: [row],
          });
          return;
        }

        const embed = new EmbedBuilder()
          .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
          .setTitle("💬 Forum Diskusi Mata Kuliah")
          .setColor(BRAND_COLOR)
          .setDescription("Gunakan `/diskusi jawab id:<kode> isi:<jawaban>` atau klik tombol untuk buka di Web.")
          .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
          .setTimestamp();

        for (const d of discussions) {
          const badge = d.isSolved ? "✅ Terjawab" : d.isPinned ? "📌 Pinned" : "💬 Terbuka";
          const sender = d.author.name || d.author.username;
          embed.addFields({
            name: `${badge} • ${d.title}`.slice(0, 250),
            value: `📚 ${d.courseName || "Umum"} | 👤 ${sender} | 💬 ${d._count.replies} balasan | 🆔 \`${d.id.slice(0, 8)}\`\n${d.content.slice(0, 120)}${d.content.length > 120 ? "..." : ""}`,
            inline: false,
          });
        }

        await reply(context, { embeds: [embed], components: [row] });
        return;
      }

      if (sub === "tanya") {
        const dbUser = await ensureBotUser(author);
        const matkulInput = context.options.getString("matkul", true).trim();
        const title = context.options.getString("judul", true).trim();
        const content = context.options.getString("isi", true).trim();
        const makeThread = Boolean(context.options.getBoolean("buat_thread"));

        const recent = await prisma.courseDiscussion.findFirst({
          where: { authorId: dbUser.id, createdAt: { gte: new Date(Date.now() - 15_000) } },
          select: { id: true },
        });
        if (recent) {
          await reply(context, { content: "⏳ Tunggu 15 detik sebelum membuat pertanyaan baru.", ephemeral: true });
          return;
        }

        const matchedCourse = await prisma.course.findFirst({
          where: {
            ...(dbUser.prodi ? { prodi: dbUser.prodi } : {}),
            OR: [
              { code: { equals: matkulInput, mode: "insensitive" } },
              { name: { contains: matkulInput, mode: "insensitive" } },
            ],
          },
          select: { id: true, name: true },
        });

        const created = await prisma.courseDiscussion.create({
          data: {
            courseId: matchedCourse?.id ?? null,
            courseName: matchedCourse?.name ?? matkulInput,
            prodi: dbUser.prodi ?? null,
            kelas: dbUser.kelas ?? null,
            title: title.slice(0, 180),
            content: content.slice(0, 2000),
            authorId: dbUser.id,
          },
        });

        const embed = new EmbedBuilder()
          .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
          .setTitle(`❓ ${created.title}`.slice(0, 250))
          .setColor(BRAND_COLOR)
          .setDescription(created.content)
          .addFields(
            { name: "📚 Mata Kuliah", value: created.courseName || "Umum", inline: true },
            { name: "🆔 Kode ID", value: `\`${created.id.slice(0, 8)}\``, inline: true },
            { name: "👤 Penanya", value: `<@${author.id}>`, inline: true },
          )
          .setFooter({ text: `${FOOTER_TEXT} | Jawab pakai /diskusi jawab id:${created.id.slice(0, 8)}`, iconURL: FOOTER_ICON })
          .setTimestamp();

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(`diskusi:solve:${created.id}`)
            .setLabel("Tandai Terjawab")
            .setEmoji("✅")
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setLabel("Buka Forum Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/discussions`),
        );

        await context.editReply({ embeds: [embed], components: [row] });

        if (makeThread && context.channel && context.channel.type === ChannelType.GuildText) {
          const msg = await context.fetchReply().catch(() => null);
          if (msg && "startThread" in msg) {
            await msg
              .startThread({
                name: `[${created.courseName || "Diskusi"}] ${created.title}`.slice(0, 95),
                autoArchiveDuration: 1440,
              })
              .catch(() => {});
          }
        }
        return;
      }

      if (sub === "jawab") {
        const dbUser = await ensureBotUser(author);
        const idPrefix = context.options.getString("id", true).trim();
        const replyBody = context.options.getString("isi", true).trim();

        if (idPrefix.length < 4) {
          await reply(context, { content: "❌ Masukkan minimal 4 karakter awalan ID diskusi.", ephemeral: true });
          return;
        }

        const target = await prisma.courseDiscussion.findFirst({
          where: {
            AND: [
              { id: { startsWith: idPrefix } },
              dbUser.prodi
                ? {
                    OR: [
                      { prodi: dbUser.prodi, kelas: dbUser.kelas },
                      { prodi: dbUser.prodi, kelas: null },
                      { prodi: null, kelas: null },
                    ],
                  }
                : { prodi: null },
            ],
          },
          select: { id: true, title: true, authorId: true },
        });

        if (!target) {
          await reply(context, { content: `❌ Diskusi dengan kode \`${idPrefix}\` tidak ditemukan.` });
          return;
        }

        await prisma.discussionReply.create({
          data: {
            discussionId: target.id,
            authorId: dbUser.id,
            content: replyBody.slice(0, 2000),
          },
        });

        if (target.authorId !== dbUser.id) {
          await prisma.notification
            .create({
              data: {
                userId: target.authorId,
                type: "DISCUSSION_REPLY",
                title: "Balasan Baru di Forum Diskusi",
                body: `${author.username} membalas "${target.title}": ${replyBody.slice(0, 120)}`,
                href: "/dashboard/discussions",
              },
            })
            .catch(() => {});
        }

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setLabel("Lihat di Forum Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/discussions`),
        );

        await reply(context, {
          content: `💬 Balasanmu untuk **${target.title}** (\`${target.id.slice(0, 8)}\`) sudah tersimpan ke Forum Web!`,
          components: [row],
        });
      }
    } catch (error) {
      console.error("[Command /diskusi]", error);
      await reply(context, { content: "❌ Gagal memproses forum diskusi.", ephemeral: true });
    }
  },
};

export default command;
