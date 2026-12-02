import { EmbedBuilder, Guild, GuildMember } from "discord.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "./constants.js";
import { resolveConfiguredChannelId } from "./channels.js";

export async function resolveWelcomeChannelId(guild: Guild): Promise<string | null> {
  return resolveConfiguredChannelId(guild, "welcome");
}

export async function createWelcomeEmbed(member: GuildMember, guild: Guild): Promise<EmbedBuilder> {
  const [rulesId, infoId, rolesId, chatId] = await Promise.all([
    resolveConfiguredChannelId(guild, "rules"),
    resolveConfiguredChannelId(guild, "info"),
    resolveConfiguredChannelId(guild, "roles"),
    resolveConfiguredChannelId(guild, "chat"),
  ]);

  const rulesRef = rulesId ? `<#${rulesId}>` : "**#rules**";
  const infoRef = infoId ? `<#${infoId}>` : "**#info**";
  const rolesRef = rolesId ? `<#${rolesId}>` : "**#roles**";
  const chatRef = chatId ? `<#${chatId}>` : "**#general**";

  const lines = [
    `Selamat datang di server **${guild.name}**! 🎉`,
    "",
    `✅ Baca peraturan di ${rulesRef} dan pengumuman di ${infoRef}.`,
    `🎭 Pastikan role Prodi & Kelas sudah sesuai di ${rolesRef} agar jadwal otomatis sinkron.`,
    `💬 Mulai diskusi bersama teman angkatan di ${chatRef}.`,
    "",
    `🎓 **TaskPanel Web v4.0:** [Buka Dashboard](${APP_URL}/dashboard)`,
    `⚡ Coba slash command: \`/panel\`, \`/jadwal\`, \`/tugas\`, \`/vault\`, \`/profil\`, dan \`/help\`.`,
  ];

  return new EmbedBuilder()
    .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
    .setTitle(`👋 Selamat Datang, ${member.user.username}!`)
    .setThumbnail(member.user.displayAvatarURL({ size: 512 }))
    .setDescription(lines.join("\n"))
    .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
    .setTimestamp()
    .setColor(BRAND_COLOR);
}
