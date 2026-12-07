import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command, Kelas, Prodi } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply, sendChannel } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import {
  ensureBotUser,
  findBotUser,
  getProdiLabel,
  hasTaskPanelPrivilege,
  memberHasDiscordAdminPerm,
} from "../../lib/academic.js";
import { fetchGuildChannelSafe, resolveConfiguredChannelId } from "../../lib/channels.js";
import { isAuthorizedGuild } from "../../lib/roles.js";

const command: Command = {
  name: "pengumuman",
  aliases: ["announce", "info"],
  category: "academic",
  description: "Lihat, buat, atau hapus pengumuman resmi di TaskPanel & Discord",
  data: new SlashCommandBuilder()
    .setName("pengumuman")
    .setDescription("Lihat, buat, atau hapus pengumuman resmi angkatan di TaskPanel")
    .addSubcommand((sub) => sub.setName("list").setDescription("Lihat pengumuman aktif terbaru dari pengurus"))
    .addSubcommand((sub) =>
      sub
        .setName("buat")
        .setDescription("Buat pengumuman baru di TaskPanel (PJ/Pengurus/Admin)")
        .addStringOption((opt) => opt.setName("judul").setDescription("Judul pengumuman").setMaxLength(120).setRequired(true))
        .addStringOption((opt) => opt.setName("isi").setDescription("Isi lengkap pengumuman").setMaxLength(1500).setRequired(true))
        .addStringOption((opt) =>
          opt
            .setName("prodi")
            .setDescription("Target prodi (kosong = semua prodi)")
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
            .setDescription("Target kelas (kosong = semua kelas)")
            .setRequired(false)
            .addChoices(
              { name: "Kelas A", value: "A" },
              { name: "Kelas B", value: "B" },
              { name: "Kelas C", value: "C" },
              { name: "Kelas D", value: "D" },
              { name: "Kelas E", value: "E" },
            ),
        )
        .addBooleanOption((opt) => opt.setName("pin").setDescription("Sematkan pengumuman di paling atas?").setRequired(false))
        .addIntegerOption((opt) =>
          opt
            .setName("hari_aktif")
            .setDescription("Otomatis kedaluwarsa setelah berapa hari (1-90)")
            .setMinValue(1)
            .setMaxValue(90)
            .setRequired(false),
        )
        .addBooleanOption((opt) =>
          opt.setName("kirim_ke_info").setDescription("Kirim embed ke channel #info / Pengumuman? (default ya)").setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("hapus")
        .setDescription("Hapus pengumuman berdasarkan ID (PJ/Pengurus/Pembuat)")
        .addStringOption((opt) =>
          opt.setName("id").setDescription("ID pengumuman (bisa 6 karakter terakhir dari list)").setRequired(true),
        ),
    ),

  async run(_client, context, args) {
    const author = getAuthor(context);
    const sub = isSlash(context) ? context.options.getSubcommand() : args[0]?.toLowerCase() === "hapus" ? "hapus" : "list";

    await deferReply(context, sub !== "list");

    try {
      if (sub === "buat") {
        if (!isSlash(context)) {
          await reply(context, { content: "Gunakan slash command `/pengumuman buat` untuk membuat pengumuman." });
          return;
        }

        const dbUser = await ensureBotUser(author);
        const member = context.guild?.members.cache.get(author.id);
        const isAllowed =
          hasTaskPanelPrivilege(dbUser.roles) ||
          (isAuthorizedGuild(context.guildId) && memberHasDiscordAdminPerm(member));

        if (!isAllowed) {
          await reply(context, {
            content: "❌ Hanya **Admin, Ketua Angkatan, PJ Kelas, atau PJ Matkul** yang bisa membuat pengumuman resmi.",
            ephemeral: true,
          });
          return;
        }

        const title = context.options.getString("judul", true).trim();
        const content = context.options.getString("isi", true).trim();
        const prodi = context.options.getString("prodi") as Prodi | null;
        const kelas = context.options.getString("kelas") as Kelas | null;
        const isPinned = context.options.getBoolean("pin") ?? false;
        const activeDays = context.options.getInteger("hari_aktif");
        const postToInfo = context.options.getBoolean("kirim_ke_info") ?? true;

        const expiresAt = activeDays ? new Date(Date.now() + activeDays * 24 * 60 * 60 * 1000) : null;

        const created = await prisma.announcement.create({
          data: {
            title,
            content,
            authorId: dbUser.id,
            prodi: prodi ?? null,
            kelas: kelas ?? null,
            isPinned,
            expiresAt,
          },
        });

        const scopeLabel = prodi ? `${getProdiLabel(prodi)}${kelas ? ` Kelas ${kelas}` : ""}` : "Semua Prodi";
        let mirrorNote = "";

        if (postToInfo && context.guild) {
          const infoChannelId = await resolveConfiguredChannelId(context.guild, "info");
          const infoChannel = await fetchGuildChannelSafe(context.guild, infoChannelId);
          if (infoChannel) {
            const infoEmbed = new EmbedBuilder()
              .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
              .setTitle(`${isPinned ? "📌 " : "📢 "}${title}`)
              .setColor(BRAND_COLOR)
              .setDescription(content.slice(0, 3900))
              .addFields(
                { name: "🎯 Target", value: scopeLabel, inline: true },
                { name: "👤 Oleh", value: `<@${author.id}>`, inline: true },
              )
              .setFooter({ text: `ID: ${created.id.slice(-8)} • ${FOOTER_TEXT}`, iconURL: FOOTER_ICON })
              .setTimestamp();

            const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
              new ButtonBuilder().setLabel("Buka Dashboard").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard`),
            );
            await sendChannel(infoChannel, { embeds: [infoEmbed], components: [row] }).catch(() => {});
            mirrorNote = `\n📨 Diteruskan ke <#${infoChannel.id}>.`;
          } else {
            mirrorNote = "\nℹ️ Channel `#info` belum diatur di `/channel-setup`, pengumuman tetap tampil di Web & `/pengumuman list`.";
          }
        }

        await reply(context, {
          content: `✅ Pengumuman **${title}** berhasil dipublikasikan (${scopeLabel}).\n🆔 ID: \`${created.id.slice(-8)}\`${mirrorNote}`,
          ephemeral: true,
        });
        return;
      }

      if (sub === "hapus") {
        const rawId = isSlash(context) ? context.options.getString("id", true).trim() : args[1]?.trim();
        if (!rawId || rawId.length < 4) {
          await reply(context, { content: "❌ Masukkan minimal 4 karakter ID pengumuman yang ingin dihapus.", ephemeral: true });
          return;
        }

        const dbUser = await ensureBotUser(author);
        const member = context.guild?.members.cache.get(author.id);
        const isPriv =
          hasTaskPanelPrivilege(dbUser.roles) ||
          (isAuthorizedGuild(context.guildId) && memberHasDiscordAdminPerm(member));

        const matches = await prisma.announcement.findMany({
          where: rawId.length >= 20 ? { id: rawId } : { id: { endsWith: rawId } },
          take: 2,
        });

        if (matches.length === 0) {
          await reply(context, { content: `❌ Pengumuman dengan ID \`${rawId}\` tidak ditemukan.`, ephemeral: true });
          return;
        }
        if (matches.length > 1) {
          await reply(context, {
            content: "⚠️ Ditemukan lebih dari 1 pengumuman dengan akhiran ID tersebut. Masukkan ID yang lebih panjang.",
            ephemeral: true,
          });
          return;
        }

        const target = matches[0];
        if (!isPriv && target.authorId !== dbUser.id) {
          await reply(context, {
            content: "❌ Kamu tidak punya izin menghapus pengumuman milik pengurus lain.",
            ephemeral: true,
          });
          return;
        }

        await prisma.announcement.delete({ where: { id: target.id } });
        await reply(context, {
          content: `🗑️ Pengumuman **${target.title}** (\`${target.id.slice(-8)}\`) telah dihapus.`,
          ephemeral: true,
        });
        return;
      }

      // Default: list
      const dbUser = await findBotUser(author.id);
      const now = new Date();

      const announcements = await prisma.announcement.findMany({
        where: {
          AND: [
            { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
            dbUser?.prodi ? { OR: [{ prodi: null }, { prodi: dbUser.prodi }] } : {},
            dbUser?.kelas ? { OR: [{ kelas: null }, { kelas: dbUser.kelas }] } : {},
          ],
        },
        include: { author: { select: { name: true, username: true } } },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        take: 6,
      });

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Buka Dashboard").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard`),
      );

      if (announcements.length === 0) {
        const emptyEmbed = new EmbedBuilder()
          .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
          .setTitle("📢 Pengumuman TaskPanel")
          .setColor(BRAND_COLOR)
          .setDescription("Belum ada pengumuman aktif untuk prodi/kelas kamu saat ini.")
          .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
          .setTimestamp();

        await reply(context, { embeds: [emptyEmbed], components: [row] });
        return;
      }

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle("📢 Pengumuman Terbaru TaskPanel")
        .setColor(BRAND_COLOR)
        .setDescription(
          dbUser?.prodi
            ? `Menampilkan pengumuman relevan untuk **${getProdiLabel(dbUser.prodi)}**${dbUser.kelas ? ` Kelas ${dbUser.kelas}` : ""}:`
            : "Menampilkan pengumuman terbaru angkatan:",
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      for (const a of announcements) {
        const pinBadge = a.isPinned ? "📌 " : "";
        const scopeBadge = a.prodi ? `${getProdiLabel(a.prodi)}${a.kelas ? ` Kls ${a.kelas}` : ""}` : "Semua Prodi";
        const authorName = a.author.name || a.author.username;
        const ts = Math.floor(new Date(a.createdAt).getTime() / 1000);
        const body = a.content.length > 260 ? `${a.content.slice(0, 257)}...` : a.content;

        embed.addFields({
          name: `${pinBadge}${a.title}`.slice(0, 250),
          value: `${body}\n— *${authorName} • ${scopeBadge} • <t:${ts}:R> • ID: \`${a.id.slice(-8)}\`*`,
          inline: false,
        });
      }

      await reply(context, { embeds: [embed], components: [row] });
    } catch (error) {
      console.error("[Command /pengumuman]", error);
      await reply(context, { content: "❌ Gagal memproses perintah pengumuman.", ephemeral: true });
    }
  },
};

export default command;
