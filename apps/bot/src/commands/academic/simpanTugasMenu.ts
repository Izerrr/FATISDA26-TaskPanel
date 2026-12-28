import {
  ActionRowBuilder,
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";
import { Command } from "../../types.js";
import { parseTaskNaturalLanguage, ParserCourse } from "../../lib/aiTaskParser.js";
import { findBotUser } from "../../lib/academic.js";
import { prisma } from "../../lib/prisma.js";

async function loadCoursesFast(prodi?: string | null): Promise<ParserCourse[]> {
  try {
    return await Promise.race([
      prisma.course.findMany({
        where: prodi ? { prodi: prodi as "INFORMATIKA" | "SAINS_DATA" | "INFORMATIKA_PSDKU_KEBUMEN" } : undefined,
        select: { id: true, code: true, name: true },
      }),
      new Promise<ParserCourse[]>((resolve) => setTimeout(() => resolve([]), 1200)),
    ]);
  } catch {
    return [];
  }
}

const command: Command = {
  name: "Simpan ke TaskPanel",
  category: "academic",
  kind: "context",
  description: "Simpan pesan Discord langsung menjadi tugas di TaskPanel Web",
  data: new ContextMenuCommandBuilder()
    .setName("Simpan ke TaskPanel")
    .setType(ApplicationCommandType.Message),

  async runContextMenu(_client, interaction) {
    const targetMsg = interaction.targetMessage;
    const rawContent =
      targetMsg.content?.trim() ||
      [targetMsg.embeds[0]?.title, targetMsg.embeds[0]?.description].filter(Boolean).join("\n").trim() ||
      "(Lampiran / Embed Discord)";

    const dbUser = await findBotUser(interaction.user.id).catch(() => null);
    const courses = await loadCoursesFast(dbUser?.prodi);
    const parsed = parseTaskNaturalLanguage(rawContent, courses);

    const modal = new ModalBuilder()
      .setCustomId(`tasksave:modal:${targetMsg.id}`)
      .setTitle("📌 Simpan Pesan ke TaskPanel");

    const titleInput = new TextInputBuilder()
      .setCustomId("judul")
      .setLabel("Judul Tugas")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(120)
      .setValue(parsed.title);

    const courseInput = new TextInputBuilder()
      .setCustomId("matkul")
      .setLabel("Mata Kuliah (Opsional)")
      .setStyle(TextInputStyle.Short)
      .setRequired(false)
      .setPlaceholder("Contoh: Algoritma / Basis Data");

    if (parsed.courseName) {
      courseInput.setValue(parsed.courseCode || parsed.courseName);
    }

    const deadlineInput = new TextInputBuilder()
      .setCustomId("deadline")
      .setLabel("Deadline WIB (contoh: besok 23:59 / 2026-12-05)")
      .setStyle(TextInputStyle.Short)
      .setRequired(false)
      .setValue(parsed.dueDateInput);

    const notesInput = new TextInputBuilder()
      .setCustomId("catatan")
      .setLabel("Catatan / Sumber Pesan")
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(false)
      .setValue(`${rawContent.slice(0, 820)}\n\n[Sumber Discord](${targetMsg.url})`.slice(0, 1000));

    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(courseInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(deadlineInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(notesInput),
    );

    await interaction.showModal(modal);
  },
};

export default command;
