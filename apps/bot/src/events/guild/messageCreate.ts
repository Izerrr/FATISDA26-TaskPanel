import { EmbedBuilder, Message } from "discord.js";
import { ExtendedClient } from "../../types.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { fetchAnimuGif } from "../../lib/animu.js";
import { getBotControlConfig } from "../../lib/controlConfig.js";

const PREFIX = "a!";

export const name = "messageCreate";

export const execute = async (message: Message, client: ExtendedClient) => {
  if (message.author.bot) return;

  // Auto-responder sapaan dengan GIF langsung (.gif CDN, bukan URL halaman Tenor HTML)
  if (message.content.startsWith("Selamat Malam") || message.content.startsWith("Selamat Pagi")) {
    try {
      const cfg = await getBotControlConfig();
      if (!cfg.features.greetingAutoReply) return;
      const isMorning = message.content.startsWith("Selamat Pagi");
      const gifUrl = (await fetchAnimuGif(isMorning ? "wave" : "smile")) ?? FOOTER_ICON;
      const embed = new EmbedBuilder()
        .setColor(BRAND_COLOR)
        .setTitle(isMorning ? "Selamat Pagi! ☀️" : "Selamat Malam! 🌙")
        .setDescription(
          isMorning
            ? `Selamat pagi juga kak **${message.author.username}**~ Semangat kuliah dan nugas hari ini!`
            : `Selamat malam juga kak **${message.author.username}**~ Jangan lupa cek deadline tugas di TaskPanel ya!`
        )
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setImage(gifUrl)
        .setTimestamp()
        .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON });

      return await message.reply({ embeds: [embed] });
    } catch (err) {
      console.error("[messageCreate greeting]", err);
      return;
    }
  }

  // Prefix command handler
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/ +/);
  const cmdName = args.shift()?.toLowerCase();
  if (!cmdName) return;

  const command = client.commands.get(cmdName) ?? client.commands.find((c) => c.aliases?.includes(cmdName) ?? false);

  if (!command || typeof command.run !== "function") return;

  try {
    await command.run(client, message, args);
  } catch (error) {
    console.error(error);
    if (message.channel.isSendable()) {
      await message.channel.send("❌ Terjadi kesalahan saat menjalankan command ini!");
    }
  }
};
