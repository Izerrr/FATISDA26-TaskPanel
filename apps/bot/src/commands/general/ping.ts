import { SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { reply } from "../../lib/context.js";

const command: Command = {
  name: "ping",
  description: "Cek latensi bot",
  data: new SlashCommandBuilder().setName("ping").setDescription("Cek latensi bot"),

  async run(client, context) {
    const latency = Math.max(0, Date.now() - context.createdTimestamp);
    const wsPing = Math.round(client.ws.ping);
    await reply(context, {
      content: `🏓 | Latency: **${latency}ms** · WebSocket: **${wsPing}ms**`,
    });
  },
};

export default command;
