import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command, TaskStatus } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { APP_URL, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import {
  STATUS_LABELS,
  ensureBotUser,
  hasTaskPanelPrivilege,
  memberHasDiscordAdminPerm,
  updateTaskStatusForUser,
} from "../../lib/academic.js";
import { isAuthorizedGuild } from "../../lib/roles.js";

const command: Command = {
  name: "tugas-status",
  aliases: ["tugas-selesai", "ts"],
  category: "academic",
  description: "Ubah status pengerjaan tugas (sinkron dengan Kanban TaskPanel Web)",
  data: new SlashCommandBuilder()
    .setName("tugas-status")
    .setDescription("Ubah status tugas (sinkron personal Kanban v4.0 untuk tugas kelas)")
    .addStringOption((opt) =>
      opt
        .setName("status")
        .setDescription("Status baru untuk tugas")
        .setRequired(true)
        .addChoices(
          { name: "Selesai (DONE)", value: "DONE" },
          { name: "Sedang Dikerjakan (IN_PROGRESS)", value: "IN_PROGRESS" },
          { name: "Waiting List (WAITING)", value: "WAITING" },
          { name: "Perlu Review (NEED_REVIEW)", value: "NEED_REVIEW" },
          { name: "Belum Dikerjakan (TODO)", value: "TODO" },
        ),
    )
    .addStringOption((opt) =>
      opt.setName("id").setDescription("Kode ID tugas (8 karakter awal dari /tugas)").setRequired(false),
    )
    .addStringOption((opt) =>
      opt.setName("cari").setDescription("Cari judul tugas (jika lupa kode ID)").setRequired(false),
    ),

  async run(_client, context, args) {
    const author = getAuthor(context);
    const statusInput = (isSlash(context)
      ? context.options.getString("status", true)
      : args[1]?.toUpperCase() || "DONE") as TaskStatus;
    const idQuery = isSlash(context) ? context.options.getString("id")?.trim() : args[0]?.trim();
    const titleQuery = isSlash(context) ? context.options.getString("cari")?.trim() : undefined;

    if (!idQuery && !titleQuery) {
      await reply(context, {
        content: "❌ Isi minimal salah satu: `id:` (kode 8 karakter dari `/tugas`) atau `cari:` (judul tugas).",
        ephemeral: true,
      });
      return;
    }

    if (!Object.prototype.hasOwnProperty.call(STATUS_LABELS, statusInput)) {
      await reply(context, { content: "❌ Status tidak valid.", ephemeral: true });
      return;
    }

    await deferReply(context);

    try {
      const dbUser = await ensureBotUser(author);
      const userId = dbUser.id;
      const canManageClass =
        hasTaskPanelPrivilege(dbUser.roles) ||
        (isAuthorizedGuild(context.guildId) && memberHasDiscordAdminPerm(context.member));

      const classCandidatesScope = canManageClass
        ? { scope: "CLASS" as const }
        : {
            scope: "CLASS" as const,
            ...(dbUser.prodi ? { OR: [{ prodi: dbUser.prodi }, { prodi: null }] } : {}),
            ...(dbUser.kelas ? { AND: [{ OR: [{ kelas: dbUser.kelas }, { kelas: null }] }] } : {}),
          };

      const candidates = await prisma.task.findMany({
        where: {
          ...(idQuery ? { id: { startsWith: idQuery } } : {}),
          ...(titleQuery ? { title: { contains: titleQuery, mode: "insensitive" } } : {}),
          OR: [
            classCandidatesScope,
            { scope: "PERSONAL", OR: [{ createdById: userId }, { assignedTo: userId }] },
            { scope: "GROUP", OR: [{ createdById: userId }, { members: { some: { userId } } }] },
          ],
        },
        select: { id: true, title: true },
        take: 5,
      });

      if (candidates.length === 0) {
        await reply(context, {
          content: "❌ Tugas tidak ditemukan atau kamu tidak memiliki akses ke tugas tersebut. Cek daftar dengan `/tugas`.",
        });
        return;
      }

      if (candidates.length > 1 && !idQuery) {
        const list = candidates.map((c) => `• \`${c.id.slice(0, 8)}\` — **${c.title}**`).join("\n");
        await reply(context, {
          content: `🔎 Ditemukan lebih dari 1 tugas yang cocok. Jalankan lagi dengan \`id:\` spesifik:\n${list}`,
        });
        return;
      }

      const result = await updateTaskStatusForUser(candidates[0].id, userId, statusInput, canManageClass, {
        prodi: dbUser.prodi,
        kelas: dbUser.kelas,
      });
      if (!result.ok) {
        await reply(context, { content: `❌ ${result.error}` });
        return;
      }

      const target = result.task;
      const isClassTask = target.scope === "CLASS";

      const embed = new EmbedBuilder()
        .setColor(statusInput === "DONE" ? 0x10b981 : BRAND_COLOR)
        .setTitle("☑️ Status Tugas Diperbarui!")
        .setDescription(
          isClassTask
            ? "Progres **pribadi** kamu untuk tugas kelas ini telah disinkronkan ke Kanban TaskPanel Web (tidak mengubah progres teman sekelas)."
            : "Status tugas telah disinkronkan ke Kanban TaskPanel Web.",
        )
        .addFields(
          { name: "📌 Judul", value: `**${target.title}**`, inline: false },
          { name: "📚 Matkul", value: target.course ? `\`${target.course.code}\` ${target.course.name}` : "Umum", inline: true },
          { name: "🔄 Status Baru", value: STATUS_LABELS[statusInput], inline: true },
          { name: "🆔 Kode", value: `\`${target.id.slice(0, 8)}\``, inline: true },
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Buka Kanban Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/tasks`),
      );

      await reply(context, { embeds: [embed], components: [row] });
    } catch (error) {
      console.error("[Command /tugas-status]", error);
      await reply(context, { content: "❌ Gagal memperbarui status tugas.", ephemeral: true });
    }
  },
};

export default command;
