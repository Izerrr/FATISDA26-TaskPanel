import {
  Client,
  Collection,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
  SlashCommandSubcommandsOnlyBuilder,
  ContextMenuCommandBuilder,
  ChatInputCommandInteraction,
  Message,
  MessageContextMenuCommandInteraction,
} from "discord.js";

/**
 * Every slash command in this bot is hybrid: it responds to both a slash
 * interaction (`/ban @user`) and a prefix message (`a!ban @user`).
 * Context menu commands (`Simpan ke TaskPanel`) set `kind: "context"`.
 */
export type CommandContext = ChatInputCommandInteraction | Message;

export interface Command {
  data:
    | SlashCommandBuilder
    | SlashCommandOptionsOnlyBuilder
    | SlashCommandSubcommandsOnlyBuilder
    | ContextMenuCommandBuilder;
  name: string;
  description: string;
  category?: string;
  aliases?: string[];
  kind?: "slash" | "context";
  run?: (client: ExtendedClient, context: CommandContext, args: string[]) => Promise<unknown>;
  execute?: (client: ExtendedClient, interaction: ChatInputCommandInteraction) => Promise<unknown>;
  runContextMenu?: (client: ExtendedClient, interaction: MessageContextMenuCommandInteraction) => Promise<unknown>;
}

export class ExtendedClient extends Client {
  commands: Collection<string, Command> = new Collection();
}

export type TaskStatus = "TODO" | "WAITING" | "IN_PROGRESS" | "NEED_REVIEW" | "DONE";
export type TaskScope = "PERSONAL" | "GROUP" | "CLASS";
export type Kelas = "A" | "B" | "C" | "D" | "E";
export type Prodi = "INFORMATIKA" | "SAINS_DATA" | "INFORMATIKA_PSDKU_KEBUMEN";
export type TaskPanelRole = "STUDENT" | "PJ_KELAS" | "PJ_MATKUL" | "KETUA_ANGKATAN" | "ADMIN" | "OWNER";
