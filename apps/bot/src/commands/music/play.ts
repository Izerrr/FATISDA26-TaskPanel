import { spawn } from "child_process";
import {
  AudioPlayerStatus,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
} from "@discordjs/voice";
import ytSearch from "yt-search";
import { GuildMember, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { Command } from "../../types.js";
import { deferReply, getAuthor, getStringArg, isSlash, reply, sendChannel } from "../../lib/context.js";
import queue, { GuildQueue, Song, cleanupGuildMusic, killGuildAudioProcess } from "../../handlers/musicQueue.js";

const ALLOWED_YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
]);

const joiningGuilds = new Set<string>();

function isAllowedYouTubeUrl(str: string): boolean {
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    return ALLOWED_YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Streams audio via system `yt-dlp` binary instead of broken `ytdl-core`.
 * Requires `yt-dlp` and `ffmpeg` in VPS PATH.
 */
function createYtDlpResource(videoUrl: string) {
  const proc = spawn(
    "yt-dlp",
    ["--no-playlist", "-f", "bestaudio/best", "--quiet", "-o", "-", "--", videoUrl],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  proc.stderr.on("data", (chunk: Buffer) => {
    const msg = chunk.toString().trim();
    if (msg) console.warn(`[yt-dlp] ${msg}`);
  });

  proc.on("error", (err) => {
    console.error("[yt-dlp spawn error]", err.message);
  });

  return { resource: createAudioResource(proc.stdout), proc };
}

function hasYtDlpBinary(): Promise<boolean> {
  return new Promise((resolve) => {
    const check = spawn("yt-dlp", ["--version"], { stdio: "ignore" });
    check.on("error", () => resolve(false));
    check.on("close", (code) => resolve(code === 0));
  });
}

async function playSong(serverQueue: GuildQueue, song: Song): Promise<void> {
  killGuildAudioProcess(serverQueue);
  const { resource, proc } = createYtDlpResource(song.url);
  serverQueue.activeProcess = proc;
  serverQueue.player.play(resource);
  await sendChannel(serverQueue.textChannel, {
    content: `🎶 Sekarang memutar: **${song.title}** (diminta oleh ${song.requestedBy})`,
  }).catch(() => {});
}

const command: Command = {
  name: "play",
  category: "music",
  description: "Memutar musik dari YouTube di Voice Channel",
  data: new SlashCommandBuilder()
    .setName("play")
    .setDescription("Memutar musik dari YouTube lewat Voice Channel")
    .addStringOption((option) => option.setName("query").setDescription("Nama lagu atau URL YouTube").setRequired(true)),

  async run(client, context, args) {
    const guild = context.guild;
    const member = context.member as GuildMember | null;
    if (!guild || !member) return;

    const voiceChannel = member.voice.channel;
    if (!voiceChannel) {
      await reply(context, { content: "❌ Anda harus berada di voice channel untuk memutar musik!", ephemeral: true });
      return;
    }

    const botVoiceId = guild.members.me?.voice.channelId;
    if (botVoiceId && botVoiceId !== voiceChannel.id) {
      await reply(context, { content: "❌ Bot sedang digunakan di voice channel lain.", ephemeral: true });
      return;
    }

    const permissions = client.user && voiceChannel.permissionsFor(client.user);
    if (!permissions?.has(PermissionFlagsBits.Connect) || !permissions.has(PermissionFlagsBits.Speak)) {
      await reply(context, { content: "❌ Bot tidak punya izin Connect / Speak di voice channel itu.", ephemeral: true });
      return;
    }

    const queryInput = getStringArg(context, args, "query")?.trim().slice(0, 200);
    if (!queryInput) {
      await reply(context, { content: "❌ Masukkan judul lagu atau URL YouTube.", ephemeral: true });
      return;
    }

    await deferReply(context);

    if (!(await hasYtDlpBinary())) {
      await reply(context, {
        content:
          "❌ Binary `yt-dlp` belum terpasang di server VPS (`ytdl-core` sudah deprecated & diblokir YouTube).\n" +
          "Admin VPS perlu menginstal `yt-dlp` dan `ffmpeg` terlebih dahulu agar `/play` dapat memutar audio.",
      });
      return;
    }

    let videoUrl: string;
    let videoTitle: string;
    const firstWord = isSlash(context) ? queryInput : args[0];

    if (/^https?:\/\//i.test(firstWord)) {
      if (!isAllowedYouTubeUrl(firstWord)) {
        await reply(context, { content: "❌ Hanya URL YouTube resmi (`youtube.com` / `youtu.be`) yang diizinkan." });
        return;
      }
      videoUrl = firstWord;
      videoTitle = queryInput.slice(0, 150);
    } else {
      const searchResult = await ytSearch(queryInput).catch(() => null);
      const video = searchResult?.videos?.[0];
      if (!video) {
        await reply(context, { content: "❌ Tidak ada hasil video yang ditemukan di YouTube." });
        return;
      }
      videoUrl = video.url;
      videoTitle = video.title.slice(0, 150);
    }

    const song: Song = {
      title: videoTitle,
      url: videoUrl,
      requestedBy: getAuthor(context).username,
    };

    let serverQueue = queue.get(guild.id);
    if (serverQueue?.songs) {
      serverQueue.songs.push(song);
      await reply(context, {
        content: `➕ **${song.title}** ditambahkan ke antrean (#${serverQueue.songs.length}).`,
      });
      return;
    }

    if (joiningGuilds.has(guild.id)) {
      await reply(context, { content: "⏳ Bot sedang menyambung ke voice channel, coba lagi beberapa detik." });
      return;
    }

    const textChannel = context.channel;
    if (!textChannel) {
      await reply(context, { content: "❌ Channel teks tidak ditemukan." });
      return;
    }

    joiningGuilds.add(guild.id);
    try {
      const connection = joinVoiceChannel({
        channelId: voiceChannel.id,
        guildId: guild.id,
        adapterCreator: guild.voiceAdapterCreator,
      });

      const player = createAudioPlayer();
      connection.subscribe(player);

      try {
        await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
      } catch {
        connection.destroy();
        await reply(context, { content: "❌ Gagal tersambung ke voice channel dalam batas waktu." });
        return;
      }

      serverQueue = { connection, player, textChannel, songs: [song], activeProcess: null };
      queue.set(guild.id, serverQueue);

      player.on(AudioPlayerStatus.Idle, async () => {
        const current = queue.get(guild.id);
        killGuildAudioProcess(current);
        if (!current?.songs) {
          cleanupGuildMusic(guild.id);
          return;
        }
        current.songs.shift();
        const next = current.songs[0];
        if (!next) {
          cleanupGuildMusic(guild.id);
          return;
        }
        try {
          await playSong(current, next);
        } catch (err) {
          console.error("[Music Idle Next Error]", err);
          cleanupGuildMusic(guild.id);
        }
      });

      player.on("error", (err) => {
        console.error("[Music Player Error]", err);
        sendChannel(textChannel, { content: "❌ Terjadi gangguan saat memutar stream audio." }).catch(() => {});
        cleanupGuildMusic(guild.id);
      });

      try {
        const { resource, proc } = createYtDlpResource(song.url);
        serverQueue.activeProcess = proc;
        serverQueue.player.play(resource);
        await reply(context, { content: `🎶 Sekarang memutar: **${song.title}**!` });
      } catch (err) {
        console.error("[Music Play Error]", err);
        cleanupGuildMusic(guild.id);
        await reply(context, { content: "❌ Gagal memutar audio YouTube. Pastikan `yt-dlp` dan `ffmpeg` tersedia." });
      }
    } finally {
      joiningGuilds.delete(guild.id);
    }
  },
};

export default command;
