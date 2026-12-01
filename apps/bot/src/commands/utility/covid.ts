import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, getStringArg, reply } from "../../lib/context.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";

interface DiseaseCovidStat {
  cases?: number;
  todayCases?: number;
  deaths?: number;
  todayDeaths?: number;
  recovered?: number;
  active?: number;
  country?: string;
  countryInfo?: { flag?: string };
  message?: string;
}

const command: Command = {
  name: "covid",
  category: "utility",
  description: "Track statistik COVID-19 berdasarkan negara atau global",
  data: new SlashCommandBuilder()
    .setName("covid")
    .setDescription("Melacak data statistik kasus COVID-19 (via disease.sh)")
    .addStringOption((option) =>
      option
        .setName("target")
        .setDescription("Ketik nama negara (Contoh: Indonesia) atau 'all' untuk statistik global")
        .setRequired(true),
    ),

  async run(_client, context, args) {
    const author = getAuthor(context);
    const rawTarget = (getStringArg(context, args, "target") ?? "").trim();

    if (!rawTarget) {
      await reply(context, {
        content: "❌ Contoh penggunaan: `/covid target:Indonesia` atau `/covid target:all`",
        ephemeral: true,
      });
      return;
    }

    await deferReply(context);

    const isGlobal = rawTarget.toLowerCase() === "all";
    const url = isGlobal
      ? "https://disease.sh/v3/covid-19/all"
      : `https://disease.sh/v3/covid-19/countries/${encodeURIComponent(rawTarget)}`;

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(6000),
        headers: { Accept: "application/json" },
      });

      const data = (await response.json()) as DiseaseCovidStat;
      if (!response.ok || typeof data.cases !== "number") {
        await reply(context, {
          content: `❌ Negara \`${rawTarget}\` tidak ditemukan atau API sedang gangguan. Gunakan \`all\` untuk data global.`,
        });
        return;
      }

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setColor(BRAND_COLOR)
        .setTitle(isGlobal ? "🌎 Statistik Global COVID-19" : `🦠 Statistik COVID-19: ${data.country || rawTarget}`)
        .addFields(
          { name: "➤ Total Kasus", value: (data.cases ?? 0).toLocaleString("id-ID"), inline: true },
          { name: "➤ Sembuh", value: (data.recovered ?? 0).toLocaleString("id-ID"), inline: true },
          { name: "➤ Meninggal", value: (data.deaths ?? 0).toLocaleString("id-ID"), inline: true },
          { name: "➤ Kasus Aktif", value: (data.active ?? 0).toLocaleString("id-ID"), inline: true },
        )
        .setTimestamp()
        .setFooter({ text: `${FOOTER_TEXT} | Sumber: disease.sh | Oleh: ${author.tag}`, iconURL: FOOTER_ICON });

      if (data.countryInfo?.flag) {
        embed.setThumbnail(data.countryInfo.flag);
      } else {
        embed.setThumbnail(FOOTER_ICON);
      }

      await reply(context, { embeds: [embed] });
    } catch {
      await reply(context, {
        content: "❌ Gagal menghubungi API statistik COVID-19. Coba lagi nanti.",
      });
    }
  },
};

export default command;
