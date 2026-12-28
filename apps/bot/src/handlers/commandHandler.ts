import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";
import { REST, Routes } from "discord.js";
import { ExtendedClient } from "../types.js";
import { getAuthorizedGuildIds, isAuthorizedGuild } from "../lib/roles.js";

export async function loadCommands(client: ExtendedClient) {
  const commandsPath = path.join(__dirname, "..", "commands");
  if (!fs.existsSync(commandsPath)) return;

  const categories = fs.readdirSync(commandsPath);
  const slashCommandsData = [];

  for (const category of categories) {
    const categoryPath = path.join(commandsPath, category);
    if (!fs.statSync(categoryPath).isDirectory()) continue;

    const commandFiles = fs.readdirSync(categoryPath).filter((file) => file.endsWith(".ts") || file.endsWith(".js"));

    for (const file of commandFiles) {
      const filePath = path.join(categoryPath, file);
      const commandModule = await import(pathToFileURL(filePath).href);

      // Ambil objek command dengan mengecek .default ataupun modul langsung
      const command = commandModule.default?.default || commandModule.default || commandModule;

      // Cek apakah data & fungsi eksekusi ada
      const hasData = command && (command.data || command.name);
      const hasExec =
        command &&
        (typeof command.execute === "function" ||
          typeof command.run === "function" ||
          typeof command.runContextMenu === "function");

      if (hasData && hasExec) {
        command.category ??= category;
        command.kind ??= typeof command.runContextMenu === "function" ? "context" : "slash";
        const cmdName = command.data?.name || command.name;

        client.commands.set(cmdName, command);

        if (command.data && typeof command.data.toJSON === "function") {
          slashCommandsData.push(command.data.toJSON());
        } else if (command.data) {
          slashCommandsData.push(command.data);
        }

        console.log(`✅ Loaded command: [${category}] ${cmdName}`);
      } else {
        console.warn(`⚠️  Skipping ${category}/${file} — Invalid command structure.`);
      }
    }
  }

  const rest = new REST().setToken(process.env.DISCORD_BOT_TOKEN!);
  try {
    const clientId = process.env.DISCORD_CLIENT_ID!;
    console.log(`🔄 Registering ${slashCommandsData.length} slash commands to Discord API...`);

    // 1. Daftarkan langsung ke server terotorisasi (Guild-only agar tidak duplikat & muncul seketika)
    const authorizedIds = getAuthorizedGuildIds();
    if (authorizedIds.length > 0) {
      const guilds = (await rest.get(Routes.userGuilds())) as Array<{ id: string; name: string }>;
      const targetGuilds = guilds.filter((g) => isAuthorizedGuild(g.id));

      for (const g of targetGuilds) {
        console.log(`⚡ Registering guild-only slash commands to: ${g.name} (${g.id})...`);
        await rest.put(Routes.applicationGuildCommands(clientId, g.id), {
          body: slashCommandsData,
        });
      }

      if (targetGuilds.length > 0) {
        console.log("✅ Authorized Guild Slash Commands registered instantly!");
        // Bersihkan global slash commands lama agar tidak muncul duplikat di server utama
        await rest.put(Routes.applicationCommands(clientId), {
          body: [],
        });
        console.log("🧹 Cleared global slash commands (guild-only mode active).");
      } else {
        console.warn(
          `⚠️  DISCORD_GUILD_ID terkonfigurasi (${authorizedIds.join(", ")}) namun bot belum bergabung di guild tersebut. Global commands tidak diubah.`,
        );
      }
    } else {
      // Fallback global hanya bila DISCORD_GUILD_ID belum diisi
      await rest.put(Routes.applicationCommands(clientId), {
        body: slashCommandsData,
      });
      console.log("✅ Global Slash Commands registered (fallback: DISCORD_GUILD_ID kosong).");
    }
  } catch (error) {
    console.error("❌ Failed to register commands:", error);
  }
}
