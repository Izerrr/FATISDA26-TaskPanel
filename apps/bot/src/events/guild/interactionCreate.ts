import { Interaction, MessageFlags } from "discord.js";
import { ExtendedClient } from "../../types.js";
import { handleButtonInteraction, handleModalSubmit, handleStringSelectMenu } from "../../lib/interactions.js";

export default {
  name: "interactionCreate",
  async execute(interaction: Interaction, client: ExtendedClient) {
    try {
      if (interaction.isStringSelectMenu()) {
        await handleStringSelectMenu(interaction);
        return;
      }

      if (interaction.isButton()) {
        await handleButtonInteraction(interaction);
        return;
      }

      if (interaction.isModalSubmit()) {
        await handleModalSubmit(interaction);
        return;
      }

      if (interaction.isMessageContextMenuCommand()) {
        const command = client.commands?.get(interaction.commandName);
        if (command?.runContextMenu) {
          await command.runContextMenu(client, interaction);
        }
        return;
      }

      if (!interaction.isChatInputCommand()) return;

      const command = client.commands?.get(interaction.commandName) as any;
      if (!command) return;

      if (typeof command.execute === "function") {
        await command.execute(client, interaction);
      } else if (typeof command.run === "function") {
        await command.run(client, interaction, []);
      } else {
        console.error(`❌ Command ${interaction.commandName} tidak valid.`);
      }
    } catch (error) {
      const cmdLabel = "commandName" in interaction ? interaction.commandName : "component";
      console.error(`❌ Error handling interaction (${cmdLabel}):`, error);

      if (!interaction.isRepliable()) return;

      const errorMessage = {
        content: "Terjadi kesalahan saat memproses interaksi ini!",
        flags: MessageFlags.Ephemeral,
      } as const;

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(errorMessage).catch(() => {});
      } else {
        await interaction.reply(errorMessage).catch(() => {});
      }
    }
  },
};
