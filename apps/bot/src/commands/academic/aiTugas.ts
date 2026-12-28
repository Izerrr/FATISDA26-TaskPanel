import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  EmbedBuilder,
  SlashCommandBuilder,
} from "discord.js";
import { Command, TaskScope } from "../../types.js";
import { deferReply, getAuthor, getStringArg, isSlash, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { getActiveSemester } from "../../lib/settings.js";
import { ensureBotUser, hasTaskPanelPrivilege, memberHasDiscordAdminPerm } from "../../lib/academic.js";
import { smartParseTaskWithGemini } from "../../lib/aiTaskParser.js";
import { getAuthorizedGuildIds, isAuthorizedGuild } from "../../lib/roles.js";

const command: Command = {
  name: "ai-tugas",
  aliases: ["aitask", "parsetask", "smarttask"],
  category: "academic",
  description: "Parse kalimat bebas Bahasa Indonesia menjadi tugas & subtugas otomatis",
  data: new SlashCommandBuilder()
    .setName("ai-tugas")
    .setDescription("AI Quick Parse: ubah kalimat tugas jadi deadline, matkul, & subtugas otomatis")
    .addStringOption((opt) =>
      opt
        .setName("teks")
        .setDescription("Contoh: Tugas Basdat buat ERD besok jam 23:59 kelompok")
        .setMaxLength(1500)
        .setRequired(true),
    )
    .addBooleanOption((opt) =>
      opt
        .setName("buat_otomatis")
        .setDescription("Langsung simpan tanpa konfirmasi preview (default false)")
        .setRequired(false),
    ),

  async run(_client, context, args) {
    const rawText = getStringArg(context, args, "teks", 0)?.trim();
    if (!rawText || rawText.length < 4) {
      await reply(context, {
        content: "❌ Tulis instruksi tugas setelah perintah. Contoh: `/ai-tugas teks:Kumpul laporan Basdat besok 23:59`",
        ephemeral: true,
      });
      return;
    }

    const author = getAuthor(context);
    const autoCreate = isSlash(context) ? (context.options.getBoolean("buat_otomatis") ?? false) : false;
    await deferReply(context);

    try {
      const dbUser = await ensureBotUser(author);
      const courses = await prisma.course.findMany({
        where: dbUser.prodi ? { prodi: dbUser.prodi } : undefined,
        select: { id: true, code: true, name: true },
        orderBy: { name: "asc" },
      });

      const parsed = await smartParseTaskWithGemini(rawText, courses);
      const canClassTask =
        hasTaskPanelPrivilege(dbUser.roles) ||
        (isAuthorizedGuild(context.guildId) && memberHasDiscordAdminPerm(context.member));

      let effectiveScope: TaskScope = parsed.scope;
      let scopeWarning = "";
      if (effectiveScope === "CLASS" && !canClassTask) {
        effectiveScope = "PERSONAL";
        scopeWarning = "\n⚠️ *Scope `CLASS` diturunkan ke `PERSONAL` karena hanya PJ/Pengurus yang dapat membuat tugas kelas.*";
      }

      const saveParsedTask = async () => {
        const targetGuildId = isAuthorizedGuild(context.guildId)
          ? context.guildId!
          : getAuthorizedGuildIds()[0];
        if (!targetGuildId) {
          throw new Error("Server TaskPanel belum terkonfigurasi.");
        }
        await prisma.guild.upsert({
          where: { id: targetGuildId },
          create: {
            id: targetGuildId,
            name: (isAuthorizedGuild(context.guildId) ? context.guild?.name : null) || "FTSDUAENAM",
          },
          update: {},
        });
        const taskSemester = await getActiveSemester(dbUser.semester);
        const created = await prisma.task.create({
          data: {
            guildId: targetGuildId,
            title: parsed.title,
            description: parsed.description,
            scope: effectiveScope,
            status: "TODO",
            dueDate: parsed.dueDate,
            courseId: parsed.courseId,
            prodi: dbUser.prodi,
            kelas: dbUser.kelas,
            semester: taskSemester,
            createdById: dbUser.id,
            ...(effectiveScope === "GROUP"
              ? {
                  members: {
                    create: {
                      userId: dbUser.id,
                      role: "LEADER",
                    },
                  },
                }
              : {}),
            ...(parsed.subtasks.length > 0
              ? {
                  subtasks: {
                    create: parsed.subtasks.map((title, idx) => ({
                      title,
                      order: idx,
                    })),
                  },
                }
              : {}),
          },
        });
        return created;
      };

      if (autoCreate) {
        const created = await saveParsedTask();
        const webRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setLabel("Buka di TaskPanel").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/tasks`),
        );

        await reply(context, {
          content: `✅ Tugas **${created.title}** otomatis disimpan ke TaskPanel (${effectiveScope}, tenggat **${parsed.dueDateInput} WIB**)${parsed.subtasks.length > 0 ? ` beserta **${parsed.subtasks.length} subtugas**` : ""}!${scopeWarning}`,
          components: [webRow],
        });
        return;
      }

      const tsUnix = Math.floor(parsed.dueDate.getTime() / 1000);
      const previewEmbed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle("🤖 Preview AI Quick Parse Tugas")
        .setColor(BRAND_COLOR)
        .setDescription(
          `Engine: **${parsed.source === "gemini" ? "Gemini Flash + WIB Parser" : "Indonesian NLP Rule Engine"}** *(akurasi ~${Math.round(parsed.confidence * 100)}%)*${scopeWarning}`,
        )
        .addFields(
          { name: "📌 Judul", value: parsed.title, inline: false },
          {
            name: "📚 Mata Kuliah",
            value: parsed.courseCode ? `\`${parsed.courseCode}\` ${parsed.courseName}` : "*Belum cocok dengan katalog matkul*",
            inline: true,
          },
          { name: "🏷️ Scope", value: effectiveScope, inline: true },
          { name: "⏰ Deadline WIB", value: `${parsed.dueDateInput} WIB (<t:${tsUnix}:R>)`, inline: false },
          ...(parsed.subtasks.length > 0
            ? [{ name: `☑️ Subtugas Terdeteksi (${parsed.subtasks.length})`, value: parsed.subtasks.map((s) => `• ${s}`).join("\n").slice(0, 1024), inline: false }]
            : []),
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      const actionRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId("ai_task_save").setLabel("Simpan ke TaskPanel").setStyle(ButtonStyle.Success).setEmoji("✅"),
        new ButtonBuilder().setCustomId("ai_task_cancel").setLabel("Batal").setStyle(ButtonStyle.Secondary).setEmoji("✖️"),
      );

      const message = await reply(context, { embeds: [previewEmbed], components: [actionRow] });
      if (!message) return;

      const collector = message.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 120_000,
      });

      collector.on("collect", async (interaction) => {
        if (interaction.user.id !== author.id) {
          await interaction.reply({ content: "❌ Hanya pembuat perintah yang bisa mengonfirmasi.", ephemeral: true });
          return;
        }

        if (interaction.customId === "ai_task_cancel") {
          collector.stop("cancelled");
          await interaction.update({
            content: "❎ Pembuatan tugas dibatalkan.",
            embeds: [],
            components: [],
          });
          return;
        }

        if (interaction.customId === "ai_task_save") {
          collector.stop("saved");
          try {
            const created = await saveParsedTask();
            const savedRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
              new ButtonBuilder().setLabel("Buka di TaskPanel").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard/tasks`),
            );
            await interaction.update({
              content: `✅ Tugas **${created.title}** berhasil disimpan ke TaskPanel (${effectiveScope})${parsed.subtasks.length > 0 ? ` + **${parsed.subtasks.length} subtugas**` : ""}!`,
              embeds: [previewEmbed],
              components: [savedRow],
            });
          } catch (saveErr) {
            console.error("[Command /ai-tugas save]", saveErr);
            await interaction.update({
              content: "❌ Gagal menyimpan tugas ke database. Coba lagi beberapa saat.",
              components: [],
            }).catch(() => {});
          }
        }
      });

      collector.on("end", async (_collected, reason) => {
        if (reason === "time") {
          await message.edit({ components: [] }).catch(() => {});
        }
      });
    } catch (error) {
      console.error("[Command /ai-tugas]", error);
      await reply(context, { content: "❌ Gagal memproses teks tugas.", ephemeral: true });
    }
  },
};

export default command;
