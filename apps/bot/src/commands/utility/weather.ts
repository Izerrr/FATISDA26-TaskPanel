import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, getStringArg, reply } from "../../lib/context.js";
import { AUTHOR_ICON, AUTHOR_NAME, BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";

const WEATHER_CODE_LABELS: Record<number, string> = {
  0: "☀️ Cerah",
  1: "🌤️ Cerah Berawan",
  2: "⛅ Berawan Sebagian",
  3: "☁️ Mendung",
  45: "🌫️ Berkabut",
  48: "🌫️ Kabut Tebal",
  51: "🌦️ Gerimis Ringan",
  53: "🌦️ Gerimis Sedang",
  55: "🌧️ Gerimis Lebat",
  61: "🌧️ Hujan Ringan",
  63: "🌧️ Hujan Sedang",
  65: "🌧️ Hujan Lebat",
  80: "🌦️ Hujan Lokal Ringan",
  81: "🌧️ Hujan Lokal Sedang",
  82: "⛈️ Hujan Lokal Lebat",
  95: "⛈️ Badai Petir",
  96: "⛈️ Badai Petir & Hujan Es",
  99: "⛈️ Badai Petir Ekstrem",
};

interface OpenMeteoGeoResult {
  results?: Array<{
    name: string;
    admin1?: string;
    country?: string;
    latitude: number;
    longitude: number;
    timezone?: string;
  }>;
}

interface OpenMeteoForecastResult {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    apparent_temperature?: number;
    wind_speed_10m?: number;
    weather_code?: number;
    time?: string;
  };
}

const command: Command = {
  name: "weather",
  category: "utility",
  description: "Cek prakiraan cuaca real-time di suatu kota",
  data: new SlashCommandBuilder()
    .setName("weather")
    .setDescription("Cek cuaca di suatu kota (via Open-Meteo)")
    .addStringOption((option) => option.setName("city").setDescription("Nama kota yang ingin dicek cuacanya").setRequired(true)),

  async run(_client, context, args) {
    const author = getAuthor(context);
    const city = (getStringArg(context, args, "city") ?? "").trim();

    if (!city) {
      await reply(context, {
        content: "❌ Masukkan nama kota! Contoh: `/weather city:Surakarta`",
        ephemeral: true,
      });
      return;
    }

    await deferReply(context);

    try {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=id`,
        { signal: AbortSignal.timeout(6000) },
      );

      if (!geoRes.ok) {
        await reply(context, { content: "❌ Gagal mencari lokasi kota saat ini." });
        return;
      }

      const geoData = (await geoRes.json()) as OpenMeteoGeoResult;
      const place = geoData.results?.[0];
      if (!place) {
        await reply(context, { content: `❌ Kota **${city}** tidak ditemukan.` });
        return;
      }

      const forecastRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&timezone=auto`,
        { signal: AbortSignal.timeout(6000) },
      );

      if (!forecastRes.ok) {
        await reply(context, { content: "❌ Gagal mengambil data cuaca dari Open-Meteo." });
        return;
      }

      const forecast = (await forecastRes.json()) as OpenMeteoForecastResult;
      const current = forecast.current;
      if (!current) {
        await reply(context, { content: "❌ Data cuaca saat ini tidak tersedia." });
        return;
      }

      const locationParts = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
      const condition = WEATHER_CODE_LABELS[current.weather_code ?? -1] ?? "🌤️ Berawan";

      const embed = new EmbedBuilder()
        .setAuthor({ name: AUTHOR_NAME, iconURL: AUTHOR_ICON })
        .setTitle(`🌤️ Cuaca di ${locationParts}`)
        .setColor(BRAND_COLOR)
        .setThumbnail(FOOTER_ICON)
        .addFields(
          { name: "🌡️ Suhu", value: `${current.temperature_2m ?? "-"}°C`, inline: true },
          { name: "🤒 Terasa Seperti", value: `${current.apparent_temperature ?? "-"}°C`, inline: true },
          { name: "💧 Kelembapan", value: `${current.relative_humidity_2m ?? "-"}%`, inline: true },
          { name: "💨 Angin", value: `${current.wind_speed_10m ?? "-"} km/h`, inline: true },
          { name: "☁️ Kondisi", value: condition, inline: true },
          { name: "🕒 Zona Waktu", value: place.timezone ?? "Lokal", inline: true },
        )
        .setTimestamp()
        .setFooter({ text: `${FOOTER_TEXT} | Sumber: Open-Meteo | Oleh: ${author.tag}`, iconURL: FOOTER_ICON });

      await reply(context, { embeds: [embed] });
    } catch {
      await reply(context, { content: "❌ Terjadi kesalahan saat menghubungi layanan cuaca." });
    }
  },
};

export default command;
