import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { reply } from "../../lib/context.js";
import { BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";

const command: Command = {
  name: "utilities",
  category: "utility",
  description: "Menampilkan daftar perintah utilitas bot",
  data: new SlashCommandBuilder().setName("utilities").setDescription("Menampilkan info sub-menu utilitas"),

  async run(_client, context) {
    const embed = new EmbedBuilder()
      .setTitle("🛠️ Daftar Utilitas Bot")
      .setDescription(
        [
          "• `/belajar` — Timer fokus Pomodoro (fokus & istirahat)",
          "• `/lapor-bug` — Kirim bug / koreksi jadwal / saran ke Admin Analytics",
          "• `/weather` — Cek prakiraan cuaca real-time (Open-Meteo)",
          "• `/calculate` — Kalkulator ekspresi matematika",
          "• `/translate` — Penerjemah teks multi-bahasa",
          "• `/covid` — Statistik COVID-19 negara / global",
          "• `/suggest` — Kirim saran dengan voting 👍 👎",
          "• `/ticket` — Buat channel tiket bantuan privat",
        ].join("\n"),
      )
      .setColor(BRAND_COLOR)
      .setFooter({ text: FOOTER_TEXT, iconURL: FOOTER_ICON })
      .setTimestamp();

    await reply(context, { embeds: [embed] });
  },
};

export default command;
