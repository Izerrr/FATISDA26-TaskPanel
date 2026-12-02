import {
  ActionRowBuilder,
  ApplicationCommandType,
  ContextMenuCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";
import { Command } from "../../types.js";

/** Extracts rough course/deadline hints from a Discord announcement/message to prefill the modal. */
function guessPrefill(content: string) {
  const firstLine = content.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() ?? "";
  const cleanTitle = firstLine.replace(/[*_`~#<>@]/g, "").slice(0, 90);
  const hasTomorrow = /\bbesok\b/i.test(content);
  const isoMatch = content.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})\b/);
  const guessedDeadline = isoMatch ? `${isoMatch[1]} 23:59` : hasTomorrow ? "besok 23:59" : "lusa 23:59";
  return {
    title: cleanTitle || "Tugas dari Discord",
    deadline: guessedDeadline,
    notes: content.slice(0, 900),
  };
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
    const prefill = guessPrefill(targetMsg.content || "(Lampiran / Embed Discord)");

    const modal = new ModalBuilder()
      .setCustomId(`tasksave:modal:${targetMsg.id}`)
      .setTitle("📌 Simpan Pesan ke TaskPanel");

    const titleInput = new TextInputBuilder()
      .setCustomId("judul")
      .setLabel("Judul Tugas")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(120)
      .setValue(prefill.title);

    const courseInput = new TextInputBuilder()
      .setCustomId("matkul")
      .setLabel("Mata Kuliah (Opsional)")
      .setStyle(TextInputStyle.Short)
      .setRequired(false)
      .setPlaceholder("Contoh: Algoritma / Basis Data");

    const deadlineInput = new TextInputBuilder()
      .setCustomId("deadline")
      .setLabel("Deadline WIB (contoh: besok 23:59 / 25-12-2026)")
      .setStyle(TextInputStyle.Short)
      .setRequired(false)
      .setValue(prefill.deadline);

    const notesInput = new TextInputBuilder()
      .setCustomId("catatan")
      .setLabel("Catatan / Sumber Pesan")
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(false)
      .setValue(`${prefill.notes}\n\n[Sumber Discord](${targetMsg.url})`.slice(0, 1000));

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
