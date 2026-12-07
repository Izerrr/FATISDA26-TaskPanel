import { PermissionFlagsBits, SlashCommandBuilder, TextChannel } from "discord.js";
import { Command } from "../../types.js";
import { isSlash, reply } from "../../lib/context.js";
import { requirePermissions } from "../../lib/moderation.js";
import { sendModLog } from "../../lib/modLog.js";

const command: Command = {
  name: "clear",
  aliases: ["purge", "nuke"],
  category: "moderation",
  description: "Clear/hapus pesan di channel",
  data: new SlashCommandBuilder()
    .setName("clear")
    .setDescription("Clear/hapus pesan di channel")
    .addIntegerOption((option) =>
      option.setName("amount").setDescription("Jumlah pesan yang ingin dihapus (1-100)").setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async run(client, context, args) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageMessages))) return;

    const channel = context.channel as TextChannel;
    if (!channel || !("bulkDelete" in channel)) {
      await reply(context, { content: "❌ Perintah ini hanya bisa digunakan di text channel server.", ephemeral: true });
      return;
    }

    const rawAmount = isSlash(context) ? context.options.getInteger("amount") : /^\d+$/.test(args[0] ?? "") ? Number(args[0]) : NaN;
    const amountInput = typeof rawAmount === "number" ? rawAmount : NaN;

    if (!Number.isInteger(amountInput) || amountInput < 1 || amountInput > 100) {
      await reply(context, { content: "❌ Masukkan jumlah pesan yang valid (1–100).", ephemeral: true });
      return;
    }

    const deleteAmount = Math.min(amountInput, 100);

    // Hapus pesan perintah asli (hanya untuk jalur Prefix, karena Slash tidak ada pesan teksnya)
    if (!isSlash(context)) {
      await context.delete().catch(() => {});
    }

    try {
      const deleted = await channel.bulkDelete(deleteAmount, true);
      await reply(context, { content: `🧹 Berhasil menghapus \`${deleted.size}\` pesan.` });
      if (context.guild) {
        await sendModLog({
          guild: context.guild,
          action: "Clear Messages",
          moderator: isSlash(context) ? context.user : context.author,
          details: `${deleted.size} pesan dihapus di #${channel.name}`,
          color: 0x64748b,
        });
      }
    } catch (err) {
      console.error("[Command /clear]", err);
      await reply(context, {
        content: "❌ Gagal menghapus pesan (pesan di atas 14 hari tidak dapat dihapus massal).",
        ephemeral: true,
      });
    }
  },
};

export default command;
