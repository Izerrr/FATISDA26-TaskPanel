import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  type MessageActionRowComponentBuilder,
} from "discord.js";
import { Prisma } from "@prisma/client";
import { Command, Kelas, Prodi, TaskStatus } from "../../types.js";
import { deferReply, isSlash, reply } from "../../lib/context.js";
import { BRAND_COLOR, FOOTER_TEXT, FOOTER_ICON, APP_URL } from "../../lib/constants.js";
import { isMissingTableError, prisma } from "../../lib/prisma.js";
import { findBotUser } from "../../lib/academic.js";
import { isAuthorizedGuild } from "../../lib/roles.js";

const VALID_STATUSES: TaskStatus[] = ["TODO", "WAITING", "IN_PROGRESS", "NEED_REVIEW", "DONE"];

const command: Command = {
  name: "tugas",
  category: "academic",
  description: "Lihat daftar tugas kuliah aktif (sinkron personal Kanban v4.0)",
  data: new SlashCommandBuilder()
    .setName("tugas")
    .setDescription("Lihat daftar tugas kuliah aktif dari TaskPanel v4.0")
    .addStringOption((option) =>
      option
        .setName("kelas")
        .setDescription("Filter berdasarkan kelas (A/B/C/D/E)")
        .setRequired(false)
        .addChoices(
          { name: "Kelas A", value: "A" },
          { name: "Kelas B", value: "B" },
          { name: "Kelas C", value: "C" },
          { name: "Kelas D", value: "D" },
          { name: "Kelas E", value: "E" },
        ),
    )
    .addStringOption((option) =>
      option
        .setName("status")
        .setDescription("Filter status tugas (sesuai progres personal kamu)")
        .setRequired(false)
        .addChoices(
          { name: "Aktif (Belum Selesai)", value: "ACTIVE" },
          { name: "TODO", value: "TODO" },
          { name: "Waiting List", value: "WAITING" },
          { name: "In Progress", value: "IN_PROGRESS" },
          { name: "Need Review", value: "NEED_REVIEW" },
          { name: "Selesai (Done)", value: "DONE" },
          { name: "Semua Status", value: "ALL" },
        ),
    )
    .addStringOption((option) =>
      option
        .setName("scope")
        .setDescription("Filter tipe tugas")
        .setRequired(false)
        .addChoices(
          { name: "Semua Tugas", value: "ALL" },
          { name: "Tugas Kelas", value: "CLASS" },
          { name: "Tugas Kelompok", value: "GROUP" },
          { name: "Tugas Personal", value: "PERSONAL" },
        ),
    ),

  async run(_client, context, args) {
    const authorId = isSlash(context) ? context.user.id : context.author.id;
    let selectedKelas = isSlash(context) ? context.options.getString("kelas") : args[0]?.toUpperCase();
    const selectedStatus = isSlash(context) ? (context.options.getString("status") ?? "ACTIVE") : "ACTIVE";
    const selectedScope = isSlash(context) ? (context.options.getString("scope") ?? "ALL") : "ALL";

    const isPrivateView = selectedScope !== "CLASS";
    await deferReply(context, isPrivateView);

    try {
      const dbUser = await findBotUser(authorId);
      const userId = dbUser?.id ?? authorId;
      const canAccessClassTasks = Boolean(dbUser) || isAuthorizedGuild(context.guildId);

      if (!selectedKelas && dbUser?.kelas) {
        selectedKelas = dbUser.kelas;
      }

      const classAndParts: Prisma.TaskWhereInput[] = [];
      if (dbUser?.prodi) {
        classAndParts.push({ OR: [{ prodi: dbUser.prodi as Prodi }, { prodi: null }] });
      }
      if (selectedKelas && ["A", "B", "C", "D", "E"].includes(selectedKelas)) {
        classAndParts.push({ OR: [{ kelas: selectedKelas as Kelas }, { kelas: null }] });
      }

      const classFilter: Prisma.TaskWhereInput | null = canAccessClassTasks
        ? {
            scope: "CLASS",
            ...(classAndParts.length > 0 ? { AND: classAndParts } : {}),
          }
        : null;

      const personalFilter: Prisma.TaskWhereInput = {
        scope: "PERSONAL",
        OR: [{ createdById: userId }, { assignedTo: userId }],
      };

      const groupFilter: Prisma.TaskWhereInput = {
        scope: "GROUP",
        OR: [{ createdById: userId }, { members: { some: { userId } } }],
      };

      let whereClause: Prisma.TaskWhereInput = {};
      if (selectedScope === "CLASS") {
        if (!classFilter) {
          await reply(context, {
            content: "❌ Tugas kelas hanya dapat diakses oleh mahasiswa FTSDUAENAM yang sudah terhubung.",
            ephemeral: true,
          });
          return;
        }
        whereClause = classFilter;
      } else if (selectedScope === "GROUP") {
        whereClause = groupFilter;
      } else if (selectedScope === "PERSONAL") {
        whereClause = personalFilter;
      } else {
        whereClause = {
          OR: [...(classFilter ? [classFilter] : []), groupFilter, personalFilter],
        };
      }

      type BotTaskRow = {
        id: string;
        title: string;
        status: string;
        scope: string;
        kelas: string | null;
        dueDate: Date | null;
        course: { code: string; name: string } | null;
        members?: Array<{ id: string }>;
        subtasks?: Array<{ isDone: boolean }>;
        userProgress?: Array<{ status: string }>;
      };

      const fetchTasks = async (includeExtras: boolean): Promise<BotTaskRow[]> => {
        try {
          return await prisma.task.findMany({
            where: whereClause,
            include: {
              course: true,
              members: { select: { id: true } },
              ...(includeExtras
                ? {
                    subtasks: { select: { isDone: true } },
                    userProgress: { where: { userId }, select: { status: true } },
                  }
                : {}),
            },
            orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
            take: 250,
          });
        } catch (err) {
          if (includeExtras && isMissingTableError(err)) {
            return fetchTasks(false);
          }
          throw err;
        }
      };

      const rawTasks = await fetchTasks(true);

      const withEffectiveStatus = rawTasks.map((t) => ({
        ...t,
        effectiveStatus: (t.scope === "CLASS" ? (t.userProgress?.[0]?.status ?? t.status) : t.status) as TaskStatus,
      }));

      const filteredTasks = withEffectiveStatus.filter((t) => {
        if (selectedStatus === "ALL") return true;
        if (selectedStatus === "ACTIVE") return t.effectiveStatus !== "DONE";
        if (VALID_STATUSES.includes(selectedStatus as TaskStatus)) return t.effectiveStatus === selectedStatus;
        return true;
      });

      const tasks = filteredTasks.slice(0, 12);
      const totalCount = filteredTasks.length;

      const buttonRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Buka TaskPanel Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/tasks`),
      );

      if (tasks.length === 0) {
        const emptyEmbed = new EmbedBuilder()
          .setTitle("📋 TaskPanel — Daftar Tugas")
          .setColor(BRAND_COLOR)
          .setDescription("🎉 Tidak ada tugas kuliah yang ditemukan untuk kriteria ini!")
          .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
          .setTimestamp();

        await reply(context, { embeds: [emptyEmbed], components: [buttonRow] });
        return;
      }

      const statusIcons: Record<string, string> = {
        TODO: "📌",
        WAITING: "⏸️",
        IN_PROGRESS: "⏳",
        NEED_REVIEW: "👀",
        DONE: "✅",
      };

      const embed = new EmbedBuilder()
        .setTitle("📋 TaskPanel — Daftar Tugas Kuliah")
        .setColor(BRAND_COLOR)
        .setDescription(
          `Menampilkan **${tasks.length}** dari **${totalCount}** tugas ${selectedKelas ? `(Kelas ${selectedKelas})` : ""}\n` +
            `💡 *Gunakan \`/tugas-status id:<kode> status:<status>\` untuk update progres langsung.*`,
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      for (const t of tasks) {
        const icon = statusIcons[t.effectiveStatus] || "📌";
        const courseStr = t.course ? `\`${t.course.code}\` ${t.course.name}` : "Umum";
        const deadlineStr = t.dueDate
          ? `<t:${Math.floor(t.dueDate.getTime() / 1000)}:R> (<t:${Math.floor(t.dueDate.getTime() / 1000)}:d>)`
          : "Tidak ada deadline";
        const scopeStr =
          t.scope === "CLASS"
            ? `Kelas ${t.kelas ?? "Semua"}`
            : t.scope === "GROUP"
              ? `Kelompok (${t.members?.length ?? 0} anggota)`
              : "Personal";
        const subtasks = t.subtasks ?? [];
        const totalSubtasks = subtasks.length;
        const doneSubtasks = totalSubtasks > 0 ? subtasks.filter((s) => s.isDone).length : 0;
        const subtaskLine = totalSubtasks > 0 ? `\n☑️ **Subtugas:** ${doneSubtasks}/${totalSubtasks} selesai` : "";

        embed.addFields({
          name: `${icon} ${t.title}`.slice(0, 250),
          value: `📚 **Matkul:** ${courseStr}\n⏰ **Deadline:** ${deadlineStr}\n🏷️ **Tipe:** ${scopeStr} | **Status:** \`${t.effectiveStatus}\` | **ID:** \`${t.id.slice(0, 8)}\`${subtaskLine}`,
          inline: false,
        });
      }

      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId("tugas:select")
        .setPlaceholder("⚡ Pilih tugas untuk update status / cek subtugas...")
        .addOptions(
          tasks.slice(0, 25).map((t) => ({
            label: t.title.slice(0, 95),
            description: `${t.course?.code ?? "Umum"} • ${t.effectiveStatus}`.slice(0, 95),
            value: t.id,
          })),
        );

      const selectRow = new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(selectMenu);

      await reply(context, { embeds: [embed], components: [selectRow, buttonRow] });
    } catch (error) {
      console.error("[Command /tugas]", error);
      await reply(context, {
        content: "❌ Terjadi kesalahan saat mengambil daftar tugas dari database.",
        ephemeral: true,
      });
    }
  },
};

export default command;
