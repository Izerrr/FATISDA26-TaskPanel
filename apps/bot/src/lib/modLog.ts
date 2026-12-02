import { EmbedBuilder, Guild, TextChannel, User } from "discord.js";
import { prisma } from "./prisma.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "./constants.js";

function modLogKey(guildId: string): string {
  return `bot_modlog:${guildId}`;
}

export async function getModLogChannelId(guildId: string): Promise<string | null> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: modLogKey(guildId) } });
    if (row?.value?.trim()) return row.value.trim();
  } catch {
    // Fallback to env below
  }
  return process.env.DISCORD_CHANNEL_ID_MODLOG?.trim() || null;
}

export async function setModLogChannelId(guildId: string, channelId: string | null, updatedById?: string): Promise<void> {
  const key = modLogKey(guildId);
  if (!channelId) {
    await prisma.systemSetting.deleteMany({ where: { key } });
    return;
  }

  await prisma.systemSetting.upsert({
    where: { key },
    create: {
      key,
      value: channelId,
      description: `Channel Mod-Log untuk server ${guildId}`,
      updatedById: updatedById ?? null,
    },
    update: {
      value: channelId,
      updatedById: updatedById ?? null,
    },
  });
}

export interface ModLogPayload {
  guild: Guild;
  action: string;
  moderator: User;
  target?: User | string | null;
  reason?: string | null;
  details?: string | null;
  color?: number;
}

/** Sends a moderation audit entry to the guild's configured #mod-log channel (best-effort). */
export async function sendModLog({
  guild,
  action,
  moderator,
  target,
  reason,
  details,
  color = 0xf59e0b,
}: ModLogPayload): Promise<void> {
  try {
    const channelId = await getModLogChannelId(guild.id);
    if (!channelId) return;

    const channel = (guild.channels.cache.get(channelId) ??
      (await guild.channels.fetch(channelId).catch(() => null))) as TextChannel | null;
    if (!channel || !channel.isSendable()) return;

    const embed = new EmbedBuilder()
      .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
      .setTitle(`🛡️ Mod Log: ${action}`)
      .setColor(color ?? BRAND_COLOR)
      .addFields(
        { name: "👮 Moderator", value: `${moderator} (\`${moderator.tag}\`)`, inline: true },
        ...(target
          ? [
              {
                name: "🎯 Target",
                value: typeof target === "string" ? target : `${target} (\`${target.tag}\`)`,
                inline: true,
              },
            ]
          : []),
        ...(reason ? [{ name: "📝 Alasan", value: reason.slice(0, 500), inline: false }] : []),
        ...(details ? [{ name: "ℹ️ Detail", value: details.slice(0, 500), inline: false }] : []),
      )
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
      .setTimestamp();

    await channel.send({ embeds: [embed] });
  } catch (err) {
    console.warn("[ModLog Error]", err);
  }
}
