import { EmbedBuilder, Guild, GuildMember } from "discord.js";
import { APP_URL, AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "./constants.js";

const CHANNEL_IDS = {
  welcome: process.env.WELCOME_CHANNEL_ID || process.env.DISCORD_CHANNEL_ID_WELCOME || "",
  rules: process.env.RULES_CHANNEL_ID || "",
  info: process.env.INFO_CHANNEL_ID || "",
  roles: process.env.ROLES_CHANNEL_ID || "",
  chat: process.env.CHAT_CHANNEL_ID || "",
};

export function createWelcomeEmbed(member: GuildMember, guild: Guild): EmbedBuilder {
  const rulesChannel = CHANNEL_IDS.rules ? guild.channels.cache.get(CHANNEL_IDS.rules) : null;
  const infoChannel = CHANNEL_IDS.info ? guild.channels.cache.get(CHANNEL_IDS.info) : null;
  const rolesChannel = CHANNEL_IDS.roles ? guild.channels.cache.get(CHANNEL_IDS.roles) : null;
  const chatChannel = CHANNEL_IDS.chat ? guild.channels.cache.get(CHANNEL_IDS.chat) : null;

  const lines = [
    `Selamat datang di server **${guild.name}**! 🎉`,
    "",
    `✅ Baca peraturan di ${rulesChannel ?? "**#rules**"} dan pengumuman di ${infoChannel ?? "**#info**"}.`,
    `🎭 Pastikan role Prodi & Kelas sudah sesuai${rolesChannel ? ` di ${rolesChannel}` : ""} agar jadwal otomatis sinkron.`,
    `💬 Mulai diskusi bersama teman angkatan di ${chatChannel ?? "**#general**"}.`,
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

export { CHANNEL_IDS };
