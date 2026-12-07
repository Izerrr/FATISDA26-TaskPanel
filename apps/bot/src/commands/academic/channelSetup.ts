import { ChannelType, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command, Kelas, Prodi } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { requirePermissions } from "../../lib/moderation.js";
import { setModLogChannelId } from "../../lib/modLog.js";
import { GuildChannelSlot, resolveAllChannelAudit, updateGuildChannelSlot } from "../../lib/channels.js";
import { isAuthorizedGuild } from "../../lib/roles.js";

const command: Command = {
  name: "channel-setup",
  aliases: ["channels", "setup-channel"],
  category: "academic",
  description: "Audit dan atur semua Channel ID bot langsung dari Discord (Admin)",
  data: new SlashCommandBuilder()
    .setName("channel-setup")
    .setDescription("Audit & atur Channel ID bot (Notifier Prodi, Welcome, Info, ModLog, Voice)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub.setName("status").setDescription("Lihat status audit Channel ID bot & Notifier per Prodi"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("set")
        .setDescription("Atur channel tujuan untuk fitur server atau Notifier Prodi")
        .addStringOption((opt) =>
          opt
            .setName("tipe")
            .setDescription("Slot channel yang ingin diatur")
            .setRequired(true)
            .addChoices(
              { name: "Notifier Prodi (1 Prodi = 1 Channel)", value: "notifier_prodi" },
              { name: "Briefing / Pengingat Default", value: "briefing_default" },
              { name: "Override Per Kelas (Opsional)", value: "briefing_kelas" },
              { name: "Welcome Member Baru", value: "welcome" },
              { name: "Rules / Peraturan", value: "rules" },
              { name: "Info / Pengumuman", value: "info" },
              { name: "Suggestions (/suggest)", value: "suggest" },
              { name: "Mod Log (#mod-log)", value: "modlog" },
              { name: "Voice Channel Standby (/stay)", value: "stay_voice" },
              { name: "Chat Umum (Link Welcome, Opsional)", value: "chat" },
              { name: "Roles Channel (Opsional)", value: "roles" },
            ),
        )
        .addChannelOption((opt) =>
          opt
            .setName("channel")
            .setDescription("Pilih text/voice channel tujuan")
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice)
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("prodi")
            .setDescription("Wajib untuk Notifier Prodi atau Override Per Kelas")
            .setRequired(false)
            .addChoices(
              { name: "Informatika", value: "INFORMATIKA" },
              { name: "Sains Data", value: "SAINS_DATA" },
              { name: "Informatika PSDKU Kebumen", value: "INFORMATIKA_PSDKU_KEBUMEN" },
            ),
        )
        .addStringOption((opt) =>
          opt
            .setName("kelas")
            .setDescription("Hanya jika pakai Override Per Kelas (A-E)")
            .setRequired(false)
            .addChoices(
              { name: "Kelas A", value: "A" },
              { name: "Kelas B", value: "B" },
              { name: "Kelas C", value: "C" },
              { name: "Kelas D", value: "D" },
              { name: "Kelas E", value: "E" },
            ),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("reset")
        .setDescription("Hapus pengaturan channel tersimpan di database")
        .addStringOption((opt) =>
          opt
            .setName("tipe")
            .setDescription("Slot channel yang ingin direset")
            .setRequired(true)
            .addChoices(
              { name: "Notifier Prodi (1 Prodi = 1 Channel)", value: "notifier_prodi" },
              { name: "Briefing / Pengingat Default", value: "briefing_default" },
              { name: "Override Per Kelas (Opsional)", value: "briefing_kelas" },
              { name: "Welcome Member Baru", value: "welcome" },
              { name: "Rules / Peraturan", value: "rules" },
              { name: "Info / Pengumuman", value: "info" },
              { name: "Suggestions (/suggest)", value: "suggest" },
              { name: "Mod Log (#mod-log)", value: "modlog" },
              { name: "Voice Channel Standby (/stay)", value: "stay_voice" },
              { name: "Chat Umum (Link Welcome, Opsional)", value: "chat" },
              { name: "Roles Channel (Opsional)", value: "roles" },
            ),
        )
        .addStringOption((opt) =>
          opt
            .setName("prodi")
            .setDescription("Wajib untuk Notifier Prodi atau Override Per Kelas")
            .setRequired(false)
            .addChoices(
              { name: "Informatika", value: "INFORMATIKA" },
              { name: "Sains Data", value: "SAINS_DATA" },
              { name: "Informatika PSDKU Kebumen", value: "INFORMATIKA_PSDKU_KEBUMEN" },
            ),
        )
        .addStringOption((opt) =>
          opt
            .setName("kelas")
            .setDescription("Hanya jika reset Override Per Kelas (A-E)")
            .setRequired(false)
            .addChoices(
              { name: "Kelas A", value: "A" },
              { name: "Kelas B", value: "B" },
              { name: "Kelas C", value: "C" },
              { name: "Kelas D", value: "D" },
              { name: "Kelas E", value: "E" },
            ),
        ),
    ),

  async run(_client, context) {
    if (!(await requirePermissions(context, PermissionFlagsBits.ManageGuild))) return;
    const guild = context.guild;
    if (!guild || !isAuthorizedGuild(guild.id)) {
      await reply(context, { content: "❌ Konfigurasi channel TaskPanel hanya tersedia di server resmi FTSDUAENAM.", ephemeral: true });
      return;
    }

    const author = getAuthor(context);
    const sub = isSlash(context) ? context.options.getSubcommand() : "status";

    await deferReply(context, true);

    if (sub === "set" || sub === "reset") {
      if (!isSlash(context)) return;
      const tipe = context.options.getString("tipe", true);
      const prodi = context.options.getString("prodi") as Prodi | null;
      const kelas = context.options.getString("kelas") as Kelas | null;
      const picked = sub === "set" ? context.options.getChannel("channel", true) : null;

      if (tipe === "notifier_prodi") {
        if (!prodi) {
          await reply(context, {
            content: "❌ Untuk tipe `Notifier Prodi`, wajib pilih opsi `prodi`.",
            ephemeral: true,
          });
          return;
        }
        await updateGuildChannelSlot(guild.id, `prodi:${prodi}`, picked?.id ?? null, author.id);
        await reply(context, {
          content: picked
            ? `✅ Channel **Notifier ${prodi}** diatur ke ${picked}! Semua pengingat kelas di Prodi ini akan dikirim ke sana sambil mention role kelas masing-masing.`
            : `🧹 Pengaturan DB untuk **Notifier ${prodi}** telah direset (kembali ke auto-detect / .env).`,
          ephemeral: true,
        });
        return;
      }

      if (tipe === "briefing_kelas") {
        if (!prodi || !kelas) {
          await reply(context, {
            content: "❌ Untuk tipe `Override Per Kelas`, wajib pilih `prodi` dan `kelas`.",
            ephemeral: true,
          });
          return;
        }
        await updateGuildChannelSlot(guild.id, `class:${prodi}:${kelas}`, picked?.id ?? null, author.id);
        await reply(context, {
          content: picked
            ? `✅ Override channel **${prodi} Kelas ${kelas}** diatur ke ${picked}!`
            : `🧹 Override channel **${prodi} Kelas ${kelas}** telah direset.`,
          ephemeral: true,
        });
        return;
      }

      if (tipe === "modlog") {
        await setModLogChannelId(guild.id, picked?.id ?? null, author.id);
        await reply(context, {
          content: picked ? `✅ Channel **Mod Log** diatur ke ${picked}!` : "🧹 Channel **Mod Log** telah dinonaktifkan.",
          ephemeral: true,
        });
        return;
      }

      await updateGuildChannelSlot(guild.id, tipe as GuildChannelSlot, picked?.id ?? null, author.id);
      await reply(context, {
        content: picked ? `✅ Slot channel \`${tipe}\` diatur ke ${picked}!` : `🧹 Slot channel \`${tipe}\` direset.`,
        ephemeral: true,
      });
      return;
    }

    const { slots, prodiSlots, classOverrides } = await resolveAllChannelAudit(guild);
    const formatChannel = (id: string | null, optional = false) => {
      if (!id) return optional ? "➖ *Opsional (belum diatur)*" : "❌ **Belum Diatur** *(kosong)*";
      const ch = guild.channels.cache.get(id);
      return ch ? `✅ <#${id}> (\`${id}\`)` : `⚠️ ID \`${id}\` *(tidak ditemukan di server ini)*`;
    };

    const requiredSlots = slots.filter((s) => !s.optional);
    const optionalSlots = slots.filter((s) => s.optional);

    const embed = new EmbedBuilder()
      .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
      .setTitle(`🔧 Audit Channel ID Bot — ${guild.name}`)
      .setColor(BRAND_COLOR)
      .setDescription(
        "Sistem notifier memakai **1 Prodi = 1 Channel Notifier** dan mention role kelas spesifik (`<@&role>`).\nGunakan `/channel-setup set` untuk menyimpan konfigurasi ke database.",
      )
      .addFields(
        {
          name: "🎓 Channel Notifier Per Prodi (1 Prodi = 1 Chat)",
          value: prodiSlots
            .map((p) => `• **${p.label}:** ${formatChannel(p.id)}${p.explicitDb ? " *(DB)*" : ""}`)
            .join("\n"),
          inline: false,
        },
        {
          name: "📌 Channel Fitur Utama",
          value: requiredSlots.map((s) => `• **${s.label}:** ${formatChannel(s.id)}`).join("\n"),
          inline: false,
        },
        {
          name: "📎 Channel Opsional",
          value: optionalSlots.map((s) => `• **${s.label}:** ${formatChannel(s.id, true)}`).join("\n"),
          inline: false,
        },
      )
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
      .setTimestamp();

    if (classOverrides.length > 0) {
      embed.addFields({
        name: "🔀 Override Khusus Per Kelas",
        value: classOverrides.map((c) => `• **${c.label}:** ${formatChannel(c.id)}`).join("\n"),
        inline: false,
      });
    }

    await reply(context, { embeds: [embed], ephemeral: true });
  },
};

export default command;
