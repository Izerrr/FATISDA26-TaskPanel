import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { reply } from "../../lib/context.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";

const command: Command = {
  name: "fun",
  category: "fun",
  description: "Fun commands list",
  data: new SlashCommandBuilder().setName("fun").setDescription("Menampilkan daftar perintah hiburan/roleplay acak"),

  async run(client, context) {
    const embed = new EmbedBuilder()
      .setColor(BRAND_COLOR)
      .setTitle("🎭 Menu Hiburan & Reaksi")
      .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
      .setDescription("Command hiburan dan GIF reaksi anime yang bisa kamu gunakan:")
      .setThumbnail(FOOTER_ICON)
      .addFields(
        { name: "➤ Janken (Suit Jepang)", value: "`/janken` atau `a!janken`", inline: true },
        { name: "➤ Tanya Bot", value: "`/tanya` atau `a!tanya`", inline: true },
        { name: "➤ Meme Acak", value: "`/meme` atau `a!meme`", inline: true },
        { name: "➤ Ship Meter", value: "`/ship @user1 @user2`", inline: true },
        { name: "➤ ASCII Art", value: "`/ascii teks:...`", inline: true },
        { name: "➤ Reaksi GIF Anime", value: "`/hug`, `/pat`, `/cuddle`, `/wink`, `/punch`, `/slap`", inline: false },
      )
      .setTimestamp()
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON });

    await reply(context, { embeds: [embed] });
  },
};

export default command;
