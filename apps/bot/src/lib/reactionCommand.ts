import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import type { Command } from "../types.js";
import { deferReply, getAuthor, isSlash, reply } from "./context.js";
import { AnimuEndpoint, fetchAnimuReaction } from "./animu.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "./constants.js";

export interface ReactionCommandConfig {
  name: string;
  endpoint: AnimuEndpoint;
  description: string;
  slashDescription: string;
  requiresTarget: boolean;
  targetDescription?: string;
  missingTargetMessage?: string;
  formatTitle: (authorName: string, targetName?: string) => string;
  caption?: string;
}

/**
 * Shared factory for anime reaction GIF commands (hug, pat, wink, punch, cuddle, slap)
 * using live nekos.best / otakugifs.xyz APIs with graceful timeout handling.
 */
export function createReactionCommand(config: ReactionCommandConfig): Command {
  const builder = new SlashCommandBuilder()
    .setName(config.name)
    .setDescription(config.slashDescription);

  if (config.requiresTarget) {
    builder.addUserOption((option) =>
      option
        .setName("target")
        .setDescription(config.targetDescription ?? "User target")
        .setRequired(true),
    );
  }

  return {
    name: config.name,
    category: "fun",
    description: config.description,
    data: builder,

    async run(_client, context) {
      const author = getAuthor(context);
      const target = config.requiresTarget
        ? isSlash(context)
          ? context.options.getUser("target")
          : context.mentions.users.first()
        : null;

      if (config.requiresTarget && !target) {
        await reply(context, {
          content: config.missingTargetMessage ?? `Mention seseorang untuk \`/${config.name}\`!`,
          ephemeral: true,
        });
        return;
      }

      await deferReply(context);

      const gif = await fetchAnimuReaction(config.endpoint);
      if (!gif) {
        await reply(context, {
          content: "❌ Gagal mengambil GIF reaksi saat ini. Coba lagi sebentar ya!",
          ephemeral: true,
        });
        return;
      }

      const footerLabel = gif.animeName
        ? `${FOOTER_TEXT} | Anime: ${gif.animeName} | Oleh: ${author.tag}`
        : `${FOOTER_TEXT} | Oleh: ${author.tag}`;

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle(config.formatTitle(author.username, target?.username))
        .setImage(gif.url)
        .setColor(BRAND_COLOR)
        .setTimestamp()
        .setFooter({ text: footerLabel, iconURL: FOOTER_ICON });

      if (config.caption) {
        embed.setDescription(config.caption);
      }

      await reply(context, { embeds: [embed] });
    },
  };
}
