import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder, User } from "discord.js";
import { Command, Kelas, Prodi, TaskScope } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { BRAND_COLOR, FOOTER_TEXT, FOOTER_ICON, APP_URL } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { getActiveSemester } from "../../lib/settings.js";
import { parseWibDeadline } from "../../lib/dateParser.js";
import {
  ensureBotUser,
  hasTaskPanelPrivilege,
  memberHasDiscordAdminPerm,
  resolveOrCreateCourse,
} from "../../lib/academic.js";
import { getAuthorizedGuildIds, isAuthorizedGuild } from "../../lib/roles.js";

const command: Command = {
  name: "tugas-buat",
  category: "academic",
  description: "Buat tugas kuliah baru (Kelas, Kelompok, atau Personal) di TaskPanel",
  data: new SlashCommandBuilder()
    .setName("tugas-buat")
    .setDescription("Buat tugas baru (Kelas, Kelompok, atau Personal) di TaskPanel v4.2")
    .addStringOption((opt) =>
      opt.setName("judul").setDescription("Judul tugas (contoh: Tugas 2 Analisis Algoritma)").setRequired(true),
    )
    .addStringOption((opt) => opt.setName("matkul").setDescription("Nama atau kode mata kuliah").setRequired(true))
    .addStringOption((opt) =>
      opt
        .setName("deadline")
        .setDescription("Tenggat pengumpulan (contoh: 'besok 23:59', '2026-10-25 23:59')")
        .setRequired(true),
    )
    .addStringOption((opt) =>
      opt
        .setName("scope")
        .setDescription("Tipe tugas (default: Kelas untuk PJ/Admin, Personal untuk mahasiswa)")
        .setRequired(false)
        .addChoices(
          { name: "Tugas Kelas (Khusus PJ/Admin)", value: "CLASS" },
          { name: "Tugas Kelompok", value: "GROUP" },
          { name: "Tugas Personal", value: "PERSONAL" },
        ),
    )
    .addStringOption((opt) =>
      opt
        .setName("kelas")
        .setDescription("Kelas sasaran (A/B/C/D/E, default: kelas Anda)")
        .setRequired(false)
        .addChoices(
          { name: "Kelas A", value: "A" },
          { name: "Kelas B", value: "B" },
          { name: "Kelas C", value: "C" },
          { name: "Kelas D", value: "D" },
          { name: "Kelas E", value: "E" },
        ),
    )
    .addStringOption((opt) =>
      opt
        .setName("prodi")
        .setDescription("Program studi target (default: prodi Anda)")
        .setRequired(false)
        .addChoices(
          { name: "Informatika (Solo)", value: "INFORMATIKA" },
          { name: "Sains Data", value: "SAINS_DATA" },
          { name: "Informatika PSDKU Kebumen", value: "INFORMATIKA_PSDKU_KEBUMEN" },
        ),
    )
    .addStringOption((opt) =>
      opt.setName("deskripsi").setDescription("Instruksi atau catatan pengumpulan tugas (opsional)").setRequired(false),
    )
    .addUserOption((opt) => opt.setName("anggota1").setDescription("Anggota kelompok 1 (khusus scope GROUP)").setRequired(false))
    .addUserOption((opt) => opt.setName("anggota2").setDescription("Anggota kelompok 2 (khusus scope GROUP)").setRequired(false))
    .addUserOption((opt) => opt.setName("anggota3").setDescription("Anggota kelompok 3 (khusus scope GROUP)").setRequired(false))
    .addUserOption((opt) => opt.setName("anggota4").setDescription("Anggota kelompok 4 (khusus scope GROUP)").setRequired(false)),

  async run(_client, context, args) {
    const author = getAuthor(context);

    await deferReply(context);

    const hasDiscordAdmin = isAuthorizedGuild(context.guildId) && memberHasDiscordAdminPerm(context.member);
    const dbUser = await ensureBotUser(author, { isPrivileged: hasDiscordAdmin });
    const hasPrivilege = hasDiscordAdmin || hasTaskPanelPrivilege(dbUser.roles);

    const requestedScope = isSlash(context) ? (context.options.getString("scope") as TaskScope | null) : null;
    const mentionedUsers: User[] = isSlash(context)
      ? (["anggota1", "anggota2", "anggota3", "anggota4"] as const)
          .map((key) => context.options.getUser(key))
          .filter((u): u is User => Boolean(u && !u.bot && u.id !== author.id))
      : Array.from(context.mentions.users.values()).filter((u) => !u.bot && u.id !== author.id);

    const scope: TaskScope = requestedScope ?? (mentionedUsers.length > 0 ? "GROUP" : hasPrivilege ? "CLASS" : "PERSONAL");

    if (scope === "CLASS" && !hasPrivilege) {
      await reply(context, {
        content:
          "❌ **Akses Ditolak:** Hanya **PJ Kelas**, **PJ Matkul**, **Ketua Angkatan**, atau **Admin** yang dapat membuat tugas ber-scope `CLASS`.\n" +
          "Gunakan opsi `scope: Personal` atau `scope: Kelompok` jika ingin membuat tugas sendiri!",
        ephemeral: true,
      });
      return;
    }

    const judul = isSlash(context) ? context.options.getString("judul", true) : args[0];
    const matkulInput = isSlash(context) ? context.options.getString("matkul", true) : args[1];
    const deadlineInput = isSlash(context) ? context.options.getString("deadline", true) : args[2];
    const kelasOpt = isSlash(context)
      ? (context.options.getString("kelas") as Kelas | null)
      : (args[3]?.toUpperCase() as Kelas | null);
    const prodiOpt = isSlash(context) ? (context.options.getString("prodi") as Prodi | null) : null;
    const deskripsi = isSlash(context) ? context.options.getString("deskripsi") : args.slice(4).join(" ") || null;

    if (!judul || !matkulInput || !deadlineInput) {
      await reply(context, {
        content: "❌ Lengkapi parameter: `/tugas-buat judul:<judul> matkul:<matkul> deadline:<waktu>`",
        ephemeral: true,
      });
      return;
    }

    const cleanJudul = judul.trim().slice(0, 120);
    if (!cleanJudul) {
      await reply(context, { content: "❌ Judul tugas tidak boleh kosong.", ephemeral: true });
      return;
    }

    const parsedDueDate = parseWibDeadline(deadlineInput);
    if (!parsedDueDate) {
      await reply(context, {
        content:
          "❌ Format waktu deadline tidak dikenali! Contoh valid:\n" +
          "• `besok 23:59` / `lusa 18:00`\n" +
          "• `2026-10-25 23:59` (YYYY-MM-DD)\n" +
          "• `25-10-2026 23:59` (DD-MM-YYYY)",
        ephemeral: true,
      });
      return;
    }

    const targetProdi: Prodi = prodiOpt || dbUser.prodi || "INFORMATIKA";
    const targetKelas: Kelas | null = (kelasOpt || dbUser.kelas || null) as Kelas | null;

    try {
      const targetGuildId = isAuthorizedGuild(context.guildId)
        ? context.guildId!
        : getAuthorizedGuildIds()[0];
      if (!targetGuildId) {
        await reply(context, { content: "❌ Server TaskPanel belum terkonfigurasi.", ephemeral: true });
        return;
      }
      await prisma.guild.upsert({
        where: { id: targetGuildId },
        create: {
          id: targetGuildId,
          name: (isAuthorizedGuild(context.guildId) ? context.guild?.name : null) || "FTSDUAENAM",
        },
        update: {},
      });

      const matchedCourse = await resolveOrCreateCourse(matkulInput.trim().slice(0, 100), targetProdi, targetKelas);

      const uniqueTeammateUsers = Array.from(new Map(mentionedUsers.map((u) => [u.id, u])).values());
      const resolvedTeammates =
        scope === "GROUP"
          ? await Promise.all(
              uniqueTeammateUsers.map((u) =>
                ensureBotUser(u, { prodi: targetProdi, kelas: targetKelas }),
              ),
            )
          : [];

      const memberCreates =
        scope === "GROUP"
          ? [
              { userId: dbUser.id, role: "LEADER" },
              ...resolvedTeammates
                .filter((m) => m.id !== dbUser.id)
                .map((m) => ({ userId: m.id, role: "MEMBER" })),
            ]
          : [];

      const taskSemester = await getActiveSemester(dbUser.semester);

      const newTask = await prisma.task.create({
        data: {
          guildId: targetGuildId,
          title: cleanJudul,
          description: deskripsi?.trim().slice(0, 2000) || null,
          status: "TODO",
          scope,
          prodi: targetProdi,
          kelas: targetKelas,
          semester: taskSemester,
          courseId: matchedCourse?.id || null,
          createdById: dbUser.id,
          dueDate: parsedDueDate,
          ...(memberCreates.length > 0 ? { members: { create: memberCreates } } : {}),
        },
        include: {
          course: true,
          createdBy: true,
        },
      });

      if (scope === "GROUP" && resolvedTeammates.length > 0) {
        await prisma.notification
          .createMany({
            data: resolvedTeammates
              .filter((m) => m.id !== dbUser.id)
              .map((m) => ({
                userId: m.id,
                type: "GROUP_INVITE",
                title: "Undangan Tugas Kelompok Baru",
                body: `${author.username} menambahkanmu ke tugas kelompok "${newTask.title}"`,
                href: "/dashboard/tasks?scope=GROUP",
              })),
          })
          .catch(() => {});
      }

      await prisma.taskActivity
        .create({
          data: {
            taskId: newTask.id,
            userId: dbUser.id,
            action: "CREATED",
            newValue: `Dibuat via Discord (${scope})`,
          },
        })
        .catch(() => {});

      const dueTimestamp = Math.floor(parsedDueDate.getTime() / 1000);
      const courseStr = newTask.course ? `\`${newTask.course.code}\` ${newTask.course.name}` : matkulInput.trim();
      const memberTags = uniqueTeammateUsers.map((u) => `<@${u.id}>`).join(", ");
      const scopeLabel =
        scope === "CLASS"
          ? `${targetProdi} (Kelas ${newTask.kelas ?? "Semua"})`
          : scope === "GROUP"
            ? `Tugas Kelompok (${1 + uniqueTeammateUsers.length} anggota)`
            : "Tugas Personal";

      const embed = new EmbedBuilder()
        .setColor(BRAND_COLOR)
        .setTitle(`✅ Tugas ${scope === "CLASS" ? "Kelas" : scope === "GROUP" ? "Kelompok" : "Personal"} Berhasil Dibuat!`)
        .setDescription(
          scope === "CLASS"
            ? "Tugas kelas tersimpan ke sistem dan otomatis masuk ke **Morning Briefing** & **Pengingat Deadline** bot."
            : "Tugas tersimpan ke Kanban TaskPanel Web kamu.",
        )
        .addFields(
          { name: "📌 Judul Tugas", value: `**${newTask.title}**`, inline: false },
          { name: "🆔 Kode Task", value: `\`${newTask.id.slice(0, 8)}\``, inline: true },
          { name: "📚 Mata Kuliah", value: courseStr, inline: true },
          { name: "🏷️ Tipe / Target", value: scopeLabel, inline: true },
          {
            name: "⏰ Tenggat Waktu (Deadline)",
            value: `<t:${dueTimestamp}:F> (<t:${dueTimestamp}:R>)`,
            inline: false,
          },
          ...(memberTags ? [{ name: "👥 Anggota Kelompok", value: `<@${author.id}>, ${memberTags}`, inline: false }] : []),
          ...(newTask.description ? [{ name: "📝 Catatan / Deskripsi", value: newTask.description }] : []),
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Lihat di TaskPanel Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/tasks`),
        new ButtonBuilder().setLabel("Jadwal Kuliah").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/schedule`),
      );

      await reply(context, { embeds: [embed], components: [row] });
    } catch (error) {
      console.error("[Command /tugas-buat]", error);
      await reply(context, {
        content: "❌ Terjadi kesalahan saat menyimpan tugas baru ke database.",
        ephemeral: true,
      });
    }
  },
};

export default command;
