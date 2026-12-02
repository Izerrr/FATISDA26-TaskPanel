import { EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command, Kelas, Prodi } from "../../types.js";
import { deferReply, getAuthor, isSlash, reply } from "../../lib/context.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";
import { requirePermissions } from "../../lib/moderation.js";
import { GuildRoleSlot, resolveAllRoleAudit, updateGuildRoleSlot } from "../../lib/roles.js";
import { syncAllGuildMembers } from "../../lib/sync.js";

const command: Command = {
  name: "role-setup",
  aliases: ["rolesetup", "setup-role"],
  category: "academic",
  description: "Audit dan atur Role ID bot (PJ, Prodi, Kelas) di database tanpa edit .env",
  data: new SlashCommandBuilder()
    .setName("role-setup")
    .setDescription("Audit & atur mapping Role ID Discord (Admin, PJ, Prodi, Kelas)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) => sub.setName("status").setDescription("Lihat audit Role ID yang dipakai sinkronisasi & notifier"))
    .addSubcommand((sub) =>
      sub
        .setName("set")
        .setDescription("Simpan mapping Role ID untuk jabatan, Prodi, atau mention kelas")
        .addStringOption((opt) =>
          opt
            .setName("tipe")
            .setDescription("Slot role yang ingin diatur")
            .setRequired(true)
            .addChoices(
              { name: "Role Admin TaskPanel", value: "admin" },
              { name: "Role Ketua Angkatan", value: "ketuaAngkatan" },
              { name: "Role PJ Kelas", value: "pjKelas" },
              { name: "Role PJ Matkul", value: "pjMatkul" },
              { name: "Role Prodi Informatika", value: "informatika" },
              { name: "Role Prodi Sains Data", value: "sainsData" },
              { name: "Role Prodi PSDKU Kebumen", value: "psdkuKebumen" },
              { name: "Role Kelas Umum (isi opsi kelas)", value: "kelas" },
              { name: "Role Mention Prodi+Kelas (isi prodi & kelas)", value: "prodiKelas" },
            ),
        )
        .addRoleOption((opt) =>
          opt.setName("role").setDescription("Pilih role Discord tujuan").setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("prodi")
            .setDescription("Khusus untuk Role Mention Prodi+Kelas")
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
            .setDescription("Wajib untuk Role Kelas Umum atau Prodi+Kelas")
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
        .setDescription("Hapus mapping Role ID tersimpan di database (kembali ke .env)")
        .addStringOption((opt) =>
          opt
            .setName("tipe")
            .setDescription("Slot role yang ingin direset")
            .setRequired(true)
            .addChoices(
              { name: "Role Admin TaskPanel", value: "admin" },
              { name: "Role Ketua Angkatan", value: "ketuaAngkatan" },
              { name: "Role PJ Kelas", value: "pjKelas" },
              { name: "Role PJ Matkul", value: "pjMatkul" },
              { name: "Role Prodi Informatika", value: "informatika" },
              { name: "Role Prodi Sains Data", value: "sainsData" },
              { name: "Role Prodi PSDKU Kebumen", value: "psdkuKebumen" },
              { name: "Role Kelas Umum (isi opsi kelas)", value: "kelas" },
              { name: "Role Mention Prodi+Kelas (isi prodi & kelas)", value: "prodiKelas" },
            ),
        )
        .addStringOption((opt) =>
          opt
            .setName("prodi")
            .setDescription("Khusus untuk Role Mention Prodi+Kelas")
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
            .setDescription("Wajib untuk Role Kelas Umum atau Prodi+Kelas")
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
    if (!guild) return;

    const author = getAuthor(context);
    const sub = isSlash(context) ? context.options.getSubcommand() : "status";

    await deferReply(context, true);

    if (sub === "set" || sub === "reset") {
      if (!isSlash(context)) return;
      const tipe = context.options.getString("tipe", true);
      const prodi = context.options.getString("prodi") as Prodi | null;
      const kelas = context.options.getString("kelas") as Kelas | null;
      const pickedRole = sub === "set" ? context.options.getRole("role", true) : null;

      if (tipe === "kelas") {
        if (!kelas) {
          await reply(context, { content: "❌ Untuk tipe `Role Kelas Umum`, wajib pilih opsi `kelas`.", ephemeral: true });
          return;
        }
        await updateGuildRoleSlot(guild.id, `kelas:${kelas}`, pickedRole?.id ?? null, author.id);
      } else if (tipe === "prodiKelas") {
        if (!prodi || !kelas) {
          await reply(context, {
            content: "❌ Untuk tipe `Role Mention Prodi+Kelas`, wajib pilih opsi `prodi` dan `kelas`.",
            ephemeral: true,
          });
          return;
        }
        await updateGuildRoleSlot(guild.id, `prodiKelas:${prodi}:${kelas}`, pickedRole?.id ?? null, author.id);
      } else {
        await updateGuildRoleSlot(guild.id, tipe as GuildRoleSlot, pickedRole?.id ?? null, author.id);
      }

      const syncedCount = await syncAllGuildMembers(guild).catch(() => 0);
      await reply(context, {
        content: pickedRole
          ? `✅ Mapping role \`${tipe}\` diatur ke <@&${pickedRole.id}> (\`${pickedRole.id}\`).\n🔄 Sinkronisasi ulang **${syncedCount} anggota** selesai.`
          : `🧹 Mapping DB role \`${tipe}\` direset.\n🔄 Sinkronisasi ulang **${syncedCount} anggota** selesai.`,
        ephemeral: true,
      });
      return;
    }

    const { permissionRoles, prodiRoles, kelasRoles, mentionTargets } = await resolveAllRoleAudit(guild);
    const fmt = (id: string | null, fromDb = false) => {
      if (!id) return "❌ *Belum diatur*";
      const role = guild.roles.cache.get(id);
      const dbTag = fromDb ? " *(DB)*" : "";
      return role ? `✅ <@&${id}> (\`${id}\`)${dbTag}` : `⚠️ \`${id}\` *(tidak ditemukan)*`;
    };

    const embed = new EmbedBuilder()
      .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
      .setTitle(`🎭 Audit Role ID Bot — ${guild.name}`)
      .setColor(BRAND_COLOR)
      .setDescription(
        "Mapping ini dipakai untuk sinkronisasi jabatan Web/Bot & mention kelas pada **Notifier per Prodi**.\nGunakan `/role-setup set` untuk mengatur tanpa edit `.env`.",
      )
      .addFields(
        {
          name: "🛡️ Role Jabatan TaskPanel",
          value: permissionRoles.map((r) => `• **${r.label}:** ${fmt(r.id, r.fromDb)}`).join("\n"),
          inline: false,
        },
        {
          name: "🎓 Role Prodi",
          value: prodiRoles.map((r) => `• **${r.label}:** ${fmt(r.id, r.fromDb)}`).join("\n"),
          inline: false,
        },
        {
          name: "🏫 Role Kelas Umum (Fallback)",
          value: kelasRoles.map((r) => `• **${r.label}:** ${fmt(r.id, r.fromDb)}`).join("\n"),
          inline: false,
        },
        {
          name: "📢 Target Mention Notifier per Rombel",
          value: mentionTargets.map((m) => `• **${m.label}:** ${fmt(m.id, m.fromDb)}`).join("\n"),
          inline: false,
        },
      )
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
      .setTimestamp();

    await reply(context, { embeds: [embed], ephemeral: true });
  },
};

export default command;
