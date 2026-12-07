import { GuildMember } from "discord.js";
import { isAuthorizedGuild } from "../../lib/roles.js";
import { syncMemberToDatabase } from "../../lib/sync.js";

export const name = "guildMemberUpdate";

export const execute = async (_oldMember: GuildMember, newMember: GuildMember) => {
  if (!isAuthorizedGuild(newMember.guild.id)) return;
  await syncMemberToDatabase(newMember);
};
