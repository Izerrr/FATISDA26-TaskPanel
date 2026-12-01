import {
  MessageFlags,
  type ChatInputCommandInteraction,
  type Message,
  type User,
  type TextBasedChannel,
  type BaseMessageOptions,
  type InteractionReplyOptions,
} from "discord.js";
import type { CommandContext } from "../types.js";

/** Narrows a hybrid CommandContext down to the slash-interaction branch. */
export function isSlash(context: CommandContext): context is ChatInputCommandInteraction {
  return typeof (context as ChatInputCommandInteraction).isChatInputCommand === "function"
    ? (context as ChatInputCommandInteraction).isChatInputCommand()
    : false;
}

/** The user who triggered the command, regardless of slash vs prefix. */
export function getAuthor(context: CommandContext): User {
  return isSlash(context) ? context.user : context.author;
}

/** The channel the command was triggered in. */
export function getChannel(context: CommandContext): TextBasedChannel | null {
  return context.channel;
}

/**
 * Defers a slash interaction safely using Discord.js v14/v15 `MessageFlags.Ephemeral`
 * instead of the deprecated `{ ephemeral }` boolean option. No-op for prefix commands.
 */
export async function deferReply(context: CommandContext, ephemeral = false): Promise<void> {
  if (!isSlash(context) || context.deferred || context.replied) return;
  await context.deferReply(ephemeral ? { flags: MessageFlags.Ephemeral } : undefined).catch(() => {});
}

/**
 * Sends a reply through whichever channel the command came from:
 * `interaction.reply()` / `editReply()` / `followUp()` for slash,
 * `message.channel.send()` for prefix.
 * Translates `{ ephemeral: true }` into `flags: MessageFlags.Ephemeral`
 * so commands never emit Discord.js deprecation warnings.
 */
export async function reply(
  context: CommandContext,
  payload: BaseMessageOptions & { content?: string; ephemeral?: boolean }
) {
  const { ephemeral, ...rest } = payload;

  if (isSlash(context)) {
    if (context.deferred) {
      return context.editReply(rest);
    }
    const slashPayload: InteractionReplyOptions = ephemeral
      ? { ...rest, flags: MessageFlags.Ephemeral }
      : rest;
    if (context.replied) {
      return context.followUp(slashPayload);
    }
    return context.reply(slashPayload);
  }
  if (context.channel?.isSendable()) {
    return context.channel.send(rest);
  }
  return undefined;
}

/**
 * Safely sends to a TextBasedChannel, narrowing out the rare channel
 * types (like PartialGroupDMChannel) that don't support .send().
 * Used by commands that need to send outside the reply() flow —
 * e.g. after a deferReply(), or when posting to a different channel.
 */
export async function sendChannel(
  channel: CommandContext["channel"] | null | undefined,
  payload: BaseMessageOptions & { content?: string }
) {
  if (channel?.isSendable()) {
    return channel.send(payload);
  }
  return undefined;
}

/** Reads a string option on slash, or the raw arg tokens on prefix. */
export function getStringArg(
  context: CommandContext,
  args: string[],
  optionName: string,
  fromIndex = 0
): string | null {
  if (isSlash(context)) {
    return context.options.getString(optionName);
  }
  const value = args.slice(fromIndex).join(" ").trim();
  return value.length > 0 ? value : null;
}
