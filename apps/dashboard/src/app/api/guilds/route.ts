import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { fetchGuildDetails, fetchUserGuilds, type DiscordGuild } from "@/lib/discord";
import { prisma } from "@/lib/prisma";
import { getAuthSecret } from "@/lib/auth-secret";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({
      req,
      secret: getAuthSecret(),
    });

    const userId = (token?.userId ?? token?.discordId) as string | undefined;
    if (!userId) {
      return NextResponse.json({ error: "Belum masuk" }, { status: 401 });
    }

    const configuredGuildId = process.env.DISCORD_GUILD_ID || "1547427568599302287";

    // 1. Ambil daftar server yang dikelola dari Discord OAuth token (khusus user Discord)
    let userGuilds: DiscordGuild[] = [];
    if (token?.accessToken) {
      userGuilds = await fetchUserGuilds(token.accessToken as string).catch(() => []);
    }

    const accessibleGuilds = userGuilds.filter((guild) => {
      const isPrimary = Boolean(configuredGuildId && guild.id === configuredGuildId);
      if (isPrimary) return true;

      let permissionsBig = BigInt(0);
      try {
        permissionsBig = BigInt(guild.permissions || "0");
      } catch {
        permissionsBig = BigInt(0);
      }
      const adminBit = BigInt(0x8);
      const manageGuildBit = BigInt(0x20);
      const administrator = (permissionsBig & adminBit) === adminBit;
      const manageGuild = (permissionsBig & manageGuildBit) === manageGuildBit;

      return guild.owner || administrator || manageGuild;
    });

    // 2. Pastikan hanya server utama FTSDUAENAM yang dikembalikan sebagai fallback workspace aman
    if (accessibleGuilds.length === 0 && configuredGuildId) {
      const dbPrimary = await prisma.guild.findUnique({ where: { id: configuredGuildId } }).catch(() => null);
      const botGuild = dbPrimary ? null : await fetchGuildDetails(configuredGuildId).catch(() => null);
      accessibleGuilds.push({
        id: configuredGuildId,
        name: dbPrimary?.name || botGuild?.name || "FTSDUAENAM UNS",
        icon: dbPrimary?.icon || botGuild?.icon || null,
        owner: false,
        permissions: "0",
      });
    }

    // Urutkan agar server utama berada di posisi paling atas
    accessibleGuilds.sort((a, b) => {
      if (a.id === configuredGuildId) return -1;
      if (b.id === configuredGuildId) return 1;
      return 0;
    });

    return NextResponse.json({
      guilds: accessibleGuilds,
    });
  } catch (error) {
    console.error("[GET /api/guilds]", error);
    return NextResponse.json({ error: "Gagal memuat daftar server" }, { status: 500 });
  }
}
