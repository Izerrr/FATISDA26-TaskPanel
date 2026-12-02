import ms from "ms";
import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { getAuthor, getStringArg, isSlash, reply } from "../../lib/context.js";
import { requirePermissions, resolveTargetMember } from "../../lib/moderation.js";
import { sendModLog } from "../../lib/modLog.js";

const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

const command: Command = {
  name: "mute",
  category: "moderation",
  description: "Membungkam (timeout) seorang member selama durasi tertentu",
  data: new SlashCommandBuilder()
    .setName("mute")
    .setDescription("Membungkam (timeout) seorang member untuk sementara waktu")
    .addUserOption((option) => option.setName("target").setDescription("Member yang ingin di-mute").setRequired(true))
    .addStringOption((option) =>
      option.setName("duration").setDescription("Durasi mute (contoh: 10m, 1h, 1d — default 10m)").setRequired(false),
    )
    .addStringOption((option) => option.setName("reason").setDescription("Alasan mute (opsional)").setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  async run(_client, context, args) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ModerateMembers))) return;

    const author = getAuthor(context);
    const memberTarget = await resolveTargetMember(context, args);

    if (!memberTarget) {
      await reply(context, { content: "❌ Member tidak ditemukan.", ephemeral: true });
      return;
    }

    if (memberTarget.id === author.id) {
      await reply(context, { content: "❌ Kamu tidak bisa mute diri sendiri.", ephemeral: true });
      return;
    }

    if (!memberTarget.moderatable) {
      await reply(context, { content: "❌ Tidak bisa mute member ini (hierarki role lebih tinggi atau admin).", ephemeral: true });
      return;
    }

    const durationInput = isSlash(context)
      ? (context.options.getString("duration") ?? "10m")
      : args[1] || "10m";
    const msVal = ms(durationInput as Parameters<typeof ms>[0]);

    if (typeof msVal !== "number" || msVal <= 0 || msVal > MAX_TIMEOUT_MS) {
      await reply(context, {
        content: "❌ Format durasi tidak valid (minimal 1 detik, maksimal 28 hari). Contoh: `10m`, `1h`, `1d`.",
        ephemeral: true,
      });
      return;
    }

    const reason = getStringArg(context, args, "reason", 2) ?? `Dimute oleh ${author.tag}`;

    try {
      await memberTarget.timeout(msVal, reason);
      await reply(context, {
        content: `🔇 <@${memberTarget.user.id}> telah di-timeout selama **${ms(msVal)}**.\n📝 Alasan: ${reason}`,
      });
      await sendModLog({
        guild: memberTarget.guild,
        action: "Mute (Timeout) Member",
        moderator: author,
        target: memberTarget.user,
        reason,
        details: `Durasi: ${ms(msVal)}`,
        color: 0xf59e0b,
      });
    } catch {
      await reply(context, { content: "❌ Gagal menerapkan timeout ke member tersebut.", ephemeral: true });
    }
  },
};

export default command;
