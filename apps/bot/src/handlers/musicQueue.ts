import type { ChildProcess } from "child_process";
import { getVoiceConnection, type VoiceConnection, type AudioPlayer } from "@discordjs/voice";
import type { TextBasedChannel } from "discord.js";

export interface Song {
  title: string;
  url: string;
  requestedBy: string;
}

export interface GuildQueue {
  connection: VoiceConnection;
  player: AudioPlayer;
  textChannel: TextBasedChannel;
  songs?: Song[];
  activeProcess?: ChildProcess | null;
}

// Map<guildId, GuildQueue> — in-memory, so it resets on bot restart/redeploy.
const queue = new Map<string, GuildQueue>();

export function killGuildAudioProcess(serverQueue?: GuildQueue | null): void {
  const proc = serverQueue?.activeProcess;
  if (proc && !proc.killed) {
    proc.kill("SIGKILL");
  }
  if (serverQueue) {
    serverQueue.activeProcess = null;
  }
}

export function cleanupGuildMusic(guildId: string): void {
  const serverQueue = queue.get(guildId);
  killGuildAudioProcess(serverQueue);
  if (serverQueue) {
    serverQueue.player.stop(true);
    try {
      serverQueue.connection.destroy();
    } catch {
      // Ignore destroy race
    }
    queue.delete(guildId);
    return;
  }
  const existingConn = getVoiceConnection(guildId);
  if (existingConn) {
    try {
      existingConn.destroy();
    } catch {
      // Ignore destroy race
    }
  }
}

export default queue;
