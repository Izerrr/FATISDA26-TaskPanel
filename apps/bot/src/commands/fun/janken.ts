import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  EmbedBuilder,
  Message,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import { Command } from "../../types.js";
import { getAuthor, isSlash, sendChannel } from "../../lib/context.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";

type Choice = "batu" | "gunting" | "kertas";

const CHOICE_META: Record<Choice, { label: string; emoji: string; customId: string }> = {
  batu: { label: "Batu", emoji: "🪨", customId: "janken:batu" },
  gunting: { label: "Gunting", emoji: "✂️", customId: "janken:gunting" },
  kertas: { label: "Kertas", emoji: "📰", customId: "janken:kertas" },
};

const ALL_CHOICES: Choice[] = ["batu", "gunting", "kertas"];

function beats(a: Choice, b: Choice): boolean {
  return (a === "batu" && b === "gunting") || (a === "gunting" && b === "kertas") || (a === "kertas" && b === "batu");
}

function buildButtons(disabled = false, selected?: Choice): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    ALL_CHOICES.map((c) => {
      const meta = CHOICE_META[c];
      return new ButtonBuilder()
        .setCustomId(meta.customId)
        .setLabel(meta.label)
        .setEmoji(meta.emoji)
        .setStyle(selected === c ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(disabled);
    }),
  );
}

const command: Command = {
  name: "janken",
  category: "fun",
  description: "Bermain suit Jepang (Batu, Gunting, Kertas) bersama bot",
  data: new SlashCommandBuilder()
    .setName("janken")
    .setDescription("Bermain suit Jepang (Batu, Gunting, Kertas) bersama bot"),

  async run(_client, context) {
    const author = getAuthor(context);

    const promptEmbed = new EmbedBuilder()
      .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
      .setTitle("✊✌️🖐️ Janken (Suit Jepang)!")
      .setThumbnail(FOOTER_ICON)
      .setDescription(`**${author.username}**, pilih **Batu**, **Gunting**, atau **Kertas** lewat tombol di bawah dalam 60 detik!`)
      .setColor(BRAND_COLOR)
      .setTimestamp()
      .setFooter({ text: `${FOOTER_TEXT} | Diminta oleh: ${author.tag}`, iconURL: FOOTER_ICON });

    const row = buildButtons(false);

    let msg: Message | undefined;
    if (isSlash(context)) {
      await context.reply({ embeds: [promptEmbed], components: [row] });
      msg = await context.fetchReply();
    } else {
      msg = await sendChannel(context.channel, { embeds: [promptEmbed], components: [row] });
    }

    if (!msg) return;

    const botChoice: Choice = ALL_CHOICES[Math.floor(Math.random() * ALL_CHOICES.length)];

    try {
      const btn = await msg.awaitMessageComponent({
        componentType: ComponentType.Button,
        time: 60_000,
        filter: async (i) => {
          if (i.user.id === author.id) return true;
          await i
            .reply({
              content: `❌ Ini permainan milik **${author.username}**. Jalankan \`/janken\` sendiri untuk bermain!`,
              flags: MessageFlags.Ephemeral,
            })
            .catch(() => {});
          return false;
        },
      });

      const playerChoice = btn.customId.replace("janken:", "") as Choice;
      const pMeta = CHOICE_META[playerChoice];
      const bMeta = CHOICE_META[botChoice];

      let outcome = "🤝 Hasilnya **Seri!**";
      let color = 0xf59e0b;
      if (beats(playerChoice, botChoice)) {
        outcome = "🎉 **Kamu Menang!**";
        color = 0x10b981;
      } else if (playerChoice !== botChoice) {
        outcome = "😢 **Kamu Kalah!** Coba lagi ya~";
        color = 0xef4444;
      }

      const resultEmbed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle("🏆 Hasil Janken!")
        .setThumbnail(FOOTER_ICON)
        .setDescription(outcome)
        .addFields(
          { name: `Pilihan ${author.username}`, value: `${pMeta.emoji} **${pMeta.label}**`, inline: true },
          { name: "Pilihan Bot", value: `${bMeta.emoji} **${bMeta.label}**`, inline: true },
        )
        .setColor(color)
        .setTimestamp()
        .setFooter({ text: `${FOOTER_TEXT} | Diminta oleh: ${author.tag}`, iconURL: FOOTER_ICON });

      await btn.update({ embeds: [resultEmbed], components: [buildButtons(true, playerChoice)] });
    } catch {
      const timeoutEmbed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle("⏰ Janken Dibatalkan")
        .setDescription("Waktu habis! Kamu tidak memilih tombol dalam 60 detik.")
        .setColor(0x64748b)
        .setTimestamp()
        .setFooter({ text: `${FOOTER_TEXT} | Diminta oleh: ${author.tag}`, iconURL: FOOTER_ICON });

      await msg.edit({ embeds: [timeoutEmbed], components: [buildButtons(true)] }).catch(() => {});
    }
  },
};

export default command;
