import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonInteraction,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  ModalSubmitInteraction,
  StringSelectMenuInteraction,
} from "discord.js";
import { TaskStatus } from "../types.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "./constants.js";
import { isMissingTableError, prisma } from "./prisma.js";
import { parseWibDeadline } from "./dateParser.js";
import { getAuthorizedGuildIds, isAuthorizedGuild } from "./roles.js";
import {
  STATUS_LABELS,
  VALID_TASK_STATUSES,
  ensureBotUser,
  findBotUser,
  hasTaskPanelPrivilege,
  memberHasDiscordAdminPerm,
  resolveOrCreateCourse,
  updateTaskStatusForUser,
} from "./academic.js";

function canViewTaskRecord(
  task: {
    scope: string;
    prodi: string | null;
    kelas: string | null;
    createdById: string;
    assignedTo: string | null;
    members: Array<{ userId: string }>;
  },
  userId: string,
  userProdi: string | null,
  userKelas: string | null,
  canManageClass: boolean,
): boolean {
  if (task.scope === "PERSONAL") {
    return task.createdById === userId || task.assignedTo === userId;
  }
  if (task.scope === "GROUP") {
    return task.createdById === userId || task.assignedTo === userId || task.members.some((m) => m.userId === userId);
  }
  if (canManageClass) return true;
  if (task.prodi && userProdi && task.prodi !== userProdi) return false;
  if (task.kelas && userKelas && task.kelas !== userKelas) return false;
  return true;
}

function canMutateSubtasks(
  task: { scope: string; createdById: string; assignedTo: string | null; members: Array<{ userId: string }> },
  userId: string,
  canManageClass: boolean,
): boolean {
  if (task.scope === "CLASS") return canManageClass;
  if (task.scope === "GROUP") {
    return task.createdById === userId || task.members.some((m) => m.userId === userId);
  }
  return task.createdById === userId || task.assignedTo === userId;
}

async function buildInteractiveTaskPayload(
  taskId: string,
  userId: string,
  userProdi: string | null,
  userKelas: string | null,
  canManageClass: boolean,
) {
  const fetchTask = async (includeExtras: boolean): Promise<{
    id: string;
    title: string;
    description: string | null;
    status: string;
    scope: string;
    prodi: string | null;
    kelas: string | null;
    createdById: string;
    assignedTo: string | null;
    dueDate: Date | null;
    course: { code: string; name: string } | null;
    members: Array<{ userId: string }>;
    subtasks?: Array<{ id: string; title: string; isDone: boolean; order: number }>;
    userProgress?: Array<{ status: string }>;
  } | null> => {
    try {
      return await prisma.task.findUnique({
        where: { id: taskId },
        include: {
          course: { select: { code: true, name: true } },
          members: { select: { userId: true } },
          ...(includeExtras
            ? {
                subtasks: {
                  select: { id: true, title: true, isDone: true, order: true },
                  orderBy: [{ order: "asc" }, { createdAt: "asc" }],
                },
                userProgress: { where: { userId }, select: { status: true } },
              }
            : {}),
        },
      });
    } catch (err) {
      if (includeExtras && isMissingTableError(err)) {
        return fetchTask(false);
      }
      throw err;
    }
  };

  const task = await fetchTask(true);
  if (!task || !canViewTaskRecord(task, userId, userProdi, userKelas, canManageClass)) return null;

  const effectiveStatus = (
    task.scope === "CLASS" ? (task.userProgress?.[0]?.status ?? task.status) : task.status
  ) as TaskStatus;

  const subtasks = task.subtasks ?? [];
  const doneCount = subtasks.filter((s) => s.isDone).length;
  const deadlineText = task.dueDate
    ? `<t:${Math.floor(task.dueDate.getTime() / 1000)}:F> (<t:${Math.floor(task.dueDate.getTime() / 1000)}:R>)`
    : "Tidak ada deadline";

  const embed = new EmbedBuilder()
    .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
    .setTitle(`📌 ${task.title}`.slice(0, 250))
    .setColor(effectiveStatus === "DONE" ? 0x10b981 : BRAND_COLOR)
    .setDescription(task.description ? task.description.slice(0, 500) : "_Tidak ada deskripsi._")
    .addFields(
      {
        name: "📚 Mata Kuliah",
        value: task.course ? `\`${task.course.code}\` ${task.course.name}` : "Umum",
        inline: true,
      },
      { name: "🔄 Status Kamu", value: STATUS_LABELS[effectiveStatus] ?? effectiveStatus, inline: true },
      { name: "🏷️ Tipe", value: task.scope, inline: true },
      { name: "⏰ Deadline", value: deadlineText, inline: false },
    )
    .setFooter({ text: `${FOOTER_TEXT} | ID: ${task.id.slice(0, 8)}`, iconURL: FOOTER_ICON })
    .setTimestamp();

  if (subtasks.length > 0) {
    const subLines = subtasks.slice(0, 8).map((s) => `${s.isDone ? "✅" : "⬜"} ${s.title}`);
    embed.addFields({
      name: `☑️ Subtugas (${doneCount}/${subtasks.length})`,
      value: subLines.join("\n").slice(0, 1020),
      inline: false,
    });
  }

  const statusButtons = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`tugas:status:${task.id}:TODO`)
      .setLabel("TODO")
      .setEmoji("📌")
      .setStyle(effectiveStatus === "TODO" ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(effectiveStatus === "TODO"),
    new ButtonBuilder()
      .setCustomId(`tugas:status:${task.id}:WAITING`)
      .setLabel("Waiting")
      .setEmoji("⏸️")
      .setStyle(effectiveStatus === "WAITING" ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(effectiveStatus === "WAITING"),
    new ButtonBuilder()
      .setCustomId(`tugas:status:${task.id}:IN_PROGRESS`)
      .setLabel("In Progress")
      .setEmoji("⏳")
      .setStyle(effectiveStatus === "IN_PROGRESS" ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(effectiveStatus === "IN_PROGRESS"),
    new ButtonBuilder()
      .setCustomId(`tugas:status:${task.id}:DONE`)
      .setLabel("Selesai")
      .setEmoji("✅")
      .setStyle(effectiveStatus === "DONE" ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setDisabled(effectiveStatus === "DONE"),
    new ButtonBuilder().setLabel("Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/tasks`),
  );

  const components: ActionRowBuilder<ButtonBuilder>[] = [statusButtons];

  if (subtasks.length > 0 && canMutateSubtasks(task, userId, canManageClass)) {
    const subRow = new ActionRowBuilder<ButtonBuilder>();
    for (const st of subtasks.slice(0, 5)) {
      subRow.addComponents(
        new ButtonBuilder()
          .setCustomId(`subtask:toggle:${task.id}:${st.id}`)
          .setLabel(`${st.isDone ? "✅" : "⬜"} ${st.title}`.slice(0, 80))
          .setStyle(st.isDone ? ButtonStyle.Success : ButtonStyle.Secondary),
      );
    }
    components.push(subRow);
  }

  return { embeds: [embed], components };
}

export async function handleStringSelectMenu(interaction: StringSelectMenuInteraction): Promise<void> {
  if (interaction.customId !== "tugas:select") return;

  const taskId = interaction.values[0];
  if (!taskId) return;

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const dbUser = await ensureBotUser(interaction.user);
  const canManage =
    hasTaskPanelPrivilege(dbUser.roles) ||
    (isAuthorizedGuild(interaction.guildId) && memberHasDiscordAdminPerm(interaction.member));
  const payload = await buildInteractiveTaskPayload(taskId, dbUser.id, dbUser.prodi, dbUser.kelas, canManage);

  if (!payload) {
    await interaction.editReply({ content: "❌ Tugas tidak ditemukan atau kamu tidak memiliki akses." });
    return;
  }

  await interaction.editReply(payload);
}

export async function handleButtonInteraction(interaction: ButtonInteraction): Promise<void> {
  const parts = interaction.customId.split(":");

  if (parts[0] === "tugas" && parts[1] === "status" && parts[2] && parts[3]) {
    const [, , taskId, statusRaw] = parts;
    if (!VALID_TASK_STATUSES.includes(statusRaw as TaskStatus)) {
      await interaction.reply({ content: "❌ Status tugas tidak valid.", flags: MessageFlags.Ephemeral });
      return;
    }
    const nextStatus = statusRaw as TaskStatus;
    const dbUser = await ensureBotUser(interaction.user);
    const canManage =
      hasTaskPanelPrivilege(dbUser.roles) ||
      (isAuthorizedGuild(interaction.guildId) && memberHasDiscordAdminPerm(interaction.member));

    const res = await updateTaskStatusForUser(taskId, dbUser.id, nextStatus, canManage, {
      prodi: dbUser.prodi,
      kelas: dbUser.kelas,
    });
    if (!res.ok) {
      await interaction.reply({ content: `❌ ${res.error}`, flags: MessageFlags.Ephemeral });
      return;
    }

    const updatedPayload = await buildInteractiveTaskPayload(taskId, dbUser.id, dbUser.prodi, dbUser.kelas, canManage);
    if (updatedPayload) {
      await interaction.update(updatedPayload).catch(async () => {
        await interaction.reply({ ...updatedPayload, flags: MessageFlags.Ephemeral }).catch(() => {});
      });
    } else {
      await interaction.reply({
        content: `✅ Status **${res.task.title}** diubah menjadi ${STATUS_LABELS[nextStatus]}.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    return;
  }

  if (parts[0] === "subtask" && parts[1] === "toggle" && parts[2] && parts[3]) {
    const [, , taskId, subtaskId] = parts;
    const dbUser = await ensureBotUser(interaction.user);
    const canManage =
      hasTaskPanelPrivilege(dbUser.roles) ||
      (isAuthorizedGuild(interaction.guildId) && memberHasDiscordAdminPerm(interaction.member));

    const [task, subtask] = await Promise.all([
      prisma.task.findUnique({
        where: { id: taskId },
        select: {
          id: true,
          scope: true,
          prodi: true,
          kelas: true,
          createdById: true,
          assignedTo: true,
          members: { select: { userId: true } },
        },
      }),
      prisma.taskSubtask.findUnique({ where: { id: subtaskId } }),
    ]);

    if (!task || !subtask || subtask.taskId !== taskId) {
      await interaction.reply({ content: "❌ Subtugas tidak ditemukan.", flags: MessageFlags.Ephemeral });
      return;
    }

    if (
      !canViewTaskRecord(task, dbUser.id, dbUser.prodi, dbUser.kelas, canManage) ||
      !canMutateSubtasks(task, dbUser.id, canManage)
    ) {
      await interaction.reply({
        content: "❌ Subtugas tugas kelas hanya dapat diubah oleh PJ/Admin atau pemilik tugas.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await prisma.taskSubtask.update({
      where: { id: subtaskId },
      data: { isDone: !subtask.isDone },
    });

    const refreshed = await buildInteractiveTaskPayload(taskId, dbUser.id, dbUser.prodi, dbUser.kelas, canManage);
    if (refreshed) {
      await interaction.update(refreshed).catch(async () => {
        await interaction.reply({ ...refreshed, flags: MessageFlags.Ephemeral }).catch(() => {});
      });
    }
    return;
  }

  if (parts[0] === "diskusi" && parts[1] === "solve" && parts[2]) {
    const discussionId = parts[2];
    const dbUser = await findBotUser(interaction.user.id);
    const canManage =
      hasTaskPanelPrivilege(dbUser?.roles) ||
      (isAuthorizedGuild(interaction.guildId) && memberHasDiscordAdminPerm(interaction.member));

    const discussion = await prisma.courseDiscussion.findUnique({ where: { id: discussionId } });
    if (!discussion) {
      await interaction.reply({ content: "❌ Diskusi tidak ditemukan.", flags: MessageFlags.Ephemeral });
      return;
    }

    if (discussion.authorId !== (dbUser?.id ?? interaction.user.id) && !canManage) {
      await interaction.reply({
        content: "❌ Hanya pembuat pertanyaan atau PJ/Admin yang bisa menandai diskusi terjawab.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    try {
      await prisma.courseDiscussion.update({
        where: { id: discussionId },
        data: { isSolved: true },
      });
    } catch (err) {
      if (!isMissingTableError(err)) throw err;
    }

    const updatedRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`diskusi:solve:${discussionId}`)
        .setLabel("Sudah Terjawab")
        .setEmoji("✅")
        .setStyle(ButtonStyle.Success)
        .setDisabled(true),
      new ButtonBuilder().setLabel("Buka Forum Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/discussions`),
    );

    await interaction.update({ components: [updatedRow] }).catch(async () => {
      await interaction.reply({ content: "✅ Diskusi ditandai terjawab.", flags: MessageFlags.Ephemeral }).catch(() => {});
    });
  }
}

export async function handleModalSubmit(interaction: ModalSubmitInteraction): Promise<void> {
  if (!interaction.customId.startsWith("tasksave:modal:")) return;

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const judul = interaction.fields.getTextInputValue("judul").trim().slice(0, 120);
  const matkulInput = interaction.fields.getTextInputValue("matkul").trim().slice(0, 100);
  const deadlineRaw = interaction.fields.getTextInputValue("deadline").trim().slice(0, 64);
  const catatanRaw = interaction.fields.getTextInputValue("catatan").trim().slice(0, 2000);

  if (!judul) {
    await interaction.editReply({ content: "❌ Judul tugas tidak boleh kosong." });
    return;
  }

  const parsedDueDate = deadlineRaw ? parseWibDeadline(deadlineRaw) : null;
  if (deadlineRaw && !parsedDueDate) {
    await interaction.editReply({
      content: "❌ Format deadline tidak valid. Gunakan misalnya `besok 23:59` atau `2026-12-25 23:59`.",
    });
    return;
  }

  try {
    const dbUser = await ensureBotUser(interaction.user);
    const authorizedGuildId = isAuthorizedGuild(interaction.guildId)
      ? interaction.guildId!
      : getAuthorizedGuildIds()[0];
    if (!authorizedGuildId) {
      await interaction.editReply({ content: "❌ Konfigurasi server TaskPanel belum tersedia." });
      return;
    }

    await prisma.guild.upsert({
      where: { id: authorizedGuildId },
      create: {
        id: authorizedGuildId,
        name: (isAuthorizedGuild(interaction.guildId) ? interaction.guild?.name : null) || "FTSDUAENAM",
      },
      update: {},
    });

    const targetProdi = dbUser.prodi || "INFORMATIKA";
    const matchedCourse = matkulInput ? await resolveOrCreateCourse(matkulInput, targetProdi, dbUser.kelas ?? null) : null;

    const task = await prisma.task.create({
      data: {
        guildId: authorizedGuildId,
        title: judul,
        description: catatanRaw || null,
        status: "TODO",
        scope: "PERSONAL",
        prodi: dbUser.prodi ?? null,
        kelas: dbUser.kelas ?? null,
        courseId: matchedCourse?.id ?? null,
        createdById: dbUser.id,
        dueDate: parsedDueDate,
      },
      include: { course: true },
    });

    await prisma.taskActivity
      .create({
        data: {
          taskId: task.id,
          userId: dbUser.id,
          action: "CREATED",
          newValue: "Disimpan dari pesan Discord (Context Menu)",
        },
      })
      .catch(() => {});

    const embed = new EmbedBuilder()
      .setColor(BRAND_COLOR)
      .setTitle("✅ Pesan Berhasil Disimpan ke TaskPanel!")
      .addFields(
        { name: "📌 Judul", value: `**${task.title}**`, inline: false },
        { name: "📚 Matkul", value: task.course ? `\`${task.course.code}\` ${task.course.name}` : matkulInput || "Umum", inline: true },
        { name: "🆔 Kode", value: `\`${task.id.slice(0, 8)}\``, inline: true },
        {
          name: "⏰ Deadline",
          value: task.dueDate ? `<t:${Math.floor(task.dueDate.getTime() / 1000)}:F>` : "Tidak ditentukan",
          inline: false,
        },
      )
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
      .setTimestamp();

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setLabel("Buka Kanban Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/tasks`),
    );

    await interaction.editReply({ embeds: [embed], components: [row] });
  } catch (err) {
    console.error("[TaskSave Modal Error]", err);
    await interaction.editReply({ content: "❌ Terjadi kesalahan saat menyimpan pesan ke TaskPanel." });
  }
}
