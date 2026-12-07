import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { getStringArg, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BOT_VERSION, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";

const CATEGORY_ORDER = ["academic", "general", "utility", "fun", "music", "moderation"] as const;
const CATEGORY_LABELS: Record<string, string> = {
  academic: "🎓 AKADEMIK & TASKPANEL V4.0",
  general: "ℹ️ UMUM",
  utility: "🛠️ UTILITAS",
  fun: "🎭 HIBURAN & REAKSI GIF",
  music: "🎵 MUSIK VOICE",
  moderation: "🛡️ MODERASI SERVER",
};

const command: Command = {
  name: "help",
  category: "general",
  description: "Menampilkan daftar semua perintah bot yang tersedia",
  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription("Menampilkan daftar semua perintah bot")
    .addStringOption((option) =>
      option.setName("command").setDescription("Nama perintah spesifik untuk info lebih detail").setRequired(false),
    ),

  async run(client, context, args) {
    const commandName = getStringArg(context, args, "command") ?? args[0] ?? null;

    if (commandName) {
      const normalized = commandName.toLowerCase().replace(/^\//, "");
      const target =
        client.commands.get(normalized) ??
        client.commands.find((cmd) => cmd.aliases?.includes(normalized) ?? false);

      if (!target) {
        await reply(context, {
          content: `❌ Perintah \`${commandName}\` tidak ditemukan.`,
          ephemeral: true,
        });
        return;
      }

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle(`📖 Help: /${target.name}`)
        .setColor(BRAND_COLOR)
        .addFields(
          { name: "Deskripsi", value: target.description || "Tidak ada deskripsi." },
          { name: "Kategori", value: (target.category || "General").toUpperCase(), inline: true },
          { name: "Aliases Prefix", value: target.aliases?.length ? target.aliases.map((a) => `\`a!${a}\``).join(", ") : "Tidak ada", inline: true },
        )
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
        .setTimestamp();

      await reply(context, { embeds: [embed] });
      return;
    }

    const categories: Record<string, string[]> = {};
    let slashCount = 0;
    client.commands.forEach((cmd) => {
      if (cmd.kind === "context") return;
      slashCount++;
      const cat = (cmd.category || "general").toLowerCase();
      (categories[cat] ??= []).push(`\`/${cmd.name}\``);
    });

    const sortedCategories = Object.keys(categories).sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a as (typeof CATEGORY_ORDER)[number]);
      const ib = CATEGORY_ORDER.indexOf(b as (typeof CATEGORY_ORDER)[number]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    const embed = new EmbedBuilder()
      .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
      .setTitle(`📚 Menu Perintah FTSDUAENAM Assistant v${BOT_VERSION}`)
      .setDescription(
        `Total **${slashCount}** slash commands (+ menu klik-kanan pesan **Simpan ke TaskPanel**).\n` +
          "Gunakan `/help command:<nama>` untuk detail masing-masing perintah.",
      )
      .setColor(BRAND_COLOR)
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
      .setTimestamp();

    for (const category of sortedCategories) {
      const cmds = categories[category].sort().join("  ");
      embed.addFields({
        name: CATEGORY_LABELS[category] ?? `➤ ${category.toUpperCase()}`,
        value: cmds.slice(0, 1020),
        inline: false,
      });
    }

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setLabel("Buka TaskPanel Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard`),
    );

    await reply(context, { embeds: [embed], components: [row] });
  },
};

export default command;
