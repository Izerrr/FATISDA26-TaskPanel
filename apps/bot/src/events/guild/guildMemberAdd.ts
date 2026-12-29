import { GuildMember, TextChannel } from "discord.js";
import { createWelcomeEmbed, resolveWelcomeChannelId } from "../../lib/welcomeEmbed.js";
import { isAuthorizedGuild } from "../../lib/roles.js";
import { syncMemberToDatabase } from "../../lib/sync.js";
import { getBotControlConfig } from "../../lib/controlConfig.js";

export const name = "guildMemberAdd";

export const execute = async (member: GuildMember) => {
  if (isAuthorizedGuild(member.guild.id)) {
    await syncMemberToDatabase(member);
  }

  const cfg = await getBotControlConfig();
  if (!cfg.features.welcomeMessage) return;

  const welcomeId = await resolveWelcomeChannelId(member.guild);
  if (!welcomeId) return;

  const channel = (member.guild.channels.cache.get(welcomeId) ??
    (await member.guild.channels.fetch(welcomeId).catch(() => null))) as TextChannel | null;
  if (!channel || !channel.isTextBased()) return;

  const embed = await createWelcomeEmbed(member, member.guild);
  await channel.send({ embeds: [embed] }).catch(() => {});
};
