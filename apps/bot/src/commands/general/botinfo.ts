import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  version,
} from "discord.js";
import { Command, ExtendedClient } from "../../types.js";
import { deferReply, reply } from "../../lib/context.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BOT_VERSION, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { prisma } from "../../lib/prisma.js";
import { resolveAllChannelAudit } from "../../lib/channels.js";
import { resolveAllRoleAudit } from "../../lib/roles.js";

const execFileAsync = promisify(execFile);

async function checkBinaryAvailable(bin: string, arg = "--version"): Promise<boolean> {
  try {
    await execFileAsync(bin, [arg], { timeout: 1500, windowsHide: true });
    return true;
  } catch (err: unknown) {
    // Some binaries return non-zero on -version, but ENOENT means missing binary
    const code = (err as { code?: string })?.code;
    return code !== "ENOENT";
  }
}

const command: Command = {
  name: "botinfo",
  aliases: ["health", "statusbot", "diagnostik"],
  category: "general",
  description: "Informasi versi V4.0, latensi DB, status channel/role, dan kesehatan sistem bot",
  data: new SlashCommandBuilder()
    .setName("botinfo")
    .setDescription("Info teknis, statistik V4.0, dan cek kesehatan bot FTSDUAENAM (/health)"),

  async run(client: ExtendedClient, context) {
    await deferReply(context);

    const uptime = process.uptime();
    const days = Math.floor(uptime / (3600 * 24));
    const hours = Math.floor((uptime % (3600 * 24)) / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const uptimeString = `${days}d ${hours}h ${minutes}m`;

    const dbStart = Date.now();
    let dbStatus = "🟢 Terhubung";
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbStatus = `🟢 Terhubung (${Date.now() - dbStart}ms)`;
    } catch {
      dbStatus = "🔴 Gangguan Koneksi";
    }

    const [hasYtdlp, hasFfmpeg] = await Promise.all([
      checkBinaryAvailable("yt-dlp", "--version"),
      checkBinaryAvailable("ffmpeg", "-version"),
    ]);

    let channelSummary = "*(Di luar server)*";
    let roleSummary = "*(Di luar server)*";
    let permSummary = "*(Di luar server)*";

    if (context.guild) {
      const [chAudit, roleAudit] = await Promise.all([
        resolveAllChannelAudit(context.guild),
        resolveAllRoleAudit(context.guild),
      ]);

      const prodiReady = chAudit.prodiSlots.filter((s) => Boolean(s.id)).length;
      const reqSlots = chAudit.slots.filter((s) => !s.optional);
      const reqReady = reqSlots.filter((s) => Boolean(s.id)).length;
      channelSummary = `• Notifier Prodi: **${prodiReady}/${chAudit.prodiSlots.length}**\n• Fitur Utama: **${reqReady}/${reqSlots.length}**`;

      const permReady = roleAudit.permissionRoles.filter((r) => Boolean(r.id)).length;
      const prodiRoleReady = roleAudit.prodiRoles.filter((r) => Boolean(r.id)).length;
      const requiredKelas = roleAudit.kelasRoles.filter((k) => !k.optional);
      const kelasReady = requiredKelas.filter((k) => Boolean(k.id)).length;
      roleSummary = `• Jabatan: **${permReady}/${roleAudit.permissionRoles.length}**\n• Prodi: **${prodiRoleReady}/${roleAudit.prodiRoles.length}** | Kelas: **${kelasReady}/${requiredKelas.length}**`;

      const me = context.guild.members.me ?? (await context.guild.members.fetchMe().catch(() => null));
      if (me) {
        const checks: Array<[bigint, string]> = [
          [PermissionFlagsBits.SendMessages, "SendMessages"],
          [PermissionFlagsBits.EmbedLinks, "EmbedLinks"],
          [PermissionFlagsBits.ManageThreads, "ManageThreads"],
          [PermissionFlagsBits.AddReactions, "AddReactions"],
          [PermissionFlagsBits.ManageMessages, "ManageMessages"],
          [PermissionFlagsBits.ModerateMembers, "ModerateMembers"],
        ];
        const missing = checks.filter(([bit]) => !me.permissions.has(bit)).map(([, label]) => label);
        permSummary = missing.length === 0 ? "🟢 Lengkap (6/6)" : `⚠️ Kurang: \`${missing.join(", ")}\``;
      }
    }

    const wsPing = client.ws.ping >= 0 ? `${Math.round(client.ws.ping)}ms` : "N/A";
    const slashCount = client.commands.filter((c) => c.kind !== "context").size;

    const embed = new EmbedBuilder()
      .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
      .setTitle(`ℹ️ Health & Bot Info — FTSDUAENAM v${BOT_VERSION}`)
      .setColor(dbStatus.startsWith("🔴") ? 0xef4444 : BRAND_COLOR)
      .setThumbnail(client.user?.displayAvatarURL() ?? FOOTER_ICON)
      .addFields(
        {
          name: "🤖 Sistem & Versi",
          value: `• Bot: **${client.user?.username ?? "Assistant"}**\n• Versi: \`v${BOT_VERSION}\`\n• Perintah: **${slashCount} slash** + Context Menu`,
          inline: true,
        },
        {
          name: "⏱️ Uptime & Runtime",
          value: `• Uptime: \`${uptimeString}\`\n• Ping WS: \`${wsPing}\`\n• Node \`${process.version}\` • djs \`v${version}\``,
          inline: true,
        },
        {
          name: "🗄️ Database & Memori",
          value: `• PostgreSQL: ${dbStatus}\n• Heap: \`${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)} MB\`\n• Guilds: **${client.guilds.cache.size}**`,
          inline: true,
        },
        {
          name: "📡 Konfigurasi Channel",
          value: `${channelSummary}\n*(Cek \`/channel-setup status\`)*`,
          inline: true,
        },
        {
          name: "🎭 Konfigurasi Role",
          value: `${roleSummary}\n*(Cek \`/role-setup status\`)*`,
          inline: true,
        },
        {
          name: "🛠️ Dependencies & Izin",
          value: `• yt-dlp: ${hasYtdlp ? "🟢 OK" : "⚠️ Tidak ada"}\n• ffmpeg: ${hasFfmpeg ? "🟢 OK" : "⚠️ Tidak ada"}\n• Izin Bot: ${permSummary}`,
          inline: true,
        },
      )
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
      .setTimestamp();

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setLabel("Buka TaskPanel Web").setStyle(ButtonStyle.Link).setURL(`${APP_URL}/dashboard`),
    );

    await reply(context, { embeds: [embed], components: [row] });
  },
};

export default command;
