import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, reply } from "../../lib/context.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";

interface MemeApiResponse {
  postLink?: string;
  subreddit?: string;
  title?: string;
  url?: string;
  nsfw?: boolean;
  ups?: number;
}

const SUBREDDITS = ["memes", "dankmemes", "me_irl", "ProgrammerHumor"] as const;

const command: Command = {
  name: "meme",
  category: "fun",
  description: "Mengambil meme acak (SFW)",
  data: new SlashCommandBuilder().setName("meme").setDescription("Mengambil gambar meme acak (SFW)"),

  async run(_client, context) {
    const author = getAuthor(context);
    await deferReply(context);

    const subreddit = SUBREDDITS[Math.floor(Math.random() * SUBREDDITS.length)];

    try {
      const res = await fetch(`https://meme-api.com/gimme/${subreddit}`, {
        signal: AbortSignal.timeout(6000),
        headers: { Accept: "application/json" },
      });

      if (!res.ok) {
        await reply(context, { content: "❌ Gagal mengambil meme saat ini. Coba lagi ya!" });
        return;
      }

      const data = (await res.json()) as MemeApiResponse;
      if (!data.url || data.nsfw) {
        await reply(context, { content: "❌ Tidak menemukan meme yang cocok saat ini. Coba lagi!" });
        return;
      }

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setColor(BRAND_COLOR)
        .setTitle(data.title?.slice(0, 240) || `From r/${data.subreddit || subreddit}`)
        .setURL(data.postLink || `https://reddit.com/r/${subreddit}`)
        .setImage(data.url)
        .setTimestamp()
        .setFooter({
          text: `${FOOTER_TEXT} | r/${data.subreddit || subreddit}${typeof data.ups === "number" ? ` • 👍 ${data.ups}` : ""} | Oleh: ${author.tag}`,
          iconURL: FOOTER_ICON,
        });

      await reply(context, { embeds: [embed] });
    } catch {
      await reply(context, { content: "❌ Layanan meme sedang tidak merespons. Coba lagi nanti!" });
    }
  },
};

export default command;
