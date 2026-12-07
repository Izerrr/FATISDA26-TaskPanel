import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { fetchGuildMember, fetchGuildMembers, fetchUserGuilds, isValidDiscordSnowflake } from "@/lib/discord";
import { getAuthSecret } from "@/lib/auth-secret";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    const userId = (token?.userId ?? token?.discordId) as string | undefined;
    if (!token || !userId) return NextResponse.json({ error: "Belum masuk" }, { status: 401 });

    const targetGuildId = params.id?.trim();
    if (!isValidDiscordSnowflake(targetGuildId)) {
      return NextResponse.json({ error: "ID server Discord tidak valid" }, { status: 400 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { discordId: true, roles: true },
    });

    const configuredGuildId = process.env.DISCORD_GUILD_ID?.trim() || "1547427568599302287";
    const isAdminOrOwner = Boolean(dbUser?.roles.some((r) => ["ADMIN", "OWNER"].includes(r)));

    if (token.accessToken) {
      const guilds = await fetchUserGuilds(token.accessToken as string);
      const isMember = guilds.some((g) => g.id === targetGuildId);
      if (!isMember) {
        return NextResponse.json({ error: "Tidak memiliki akses ke server tersebut" }, { status: 403 });
      }
    } else if (dbUser?.discordId && isValidDiscordSnowflake(dbUser.discordId)) {
      const member = await fetchGuildMember(targetGuildId, dbUser.discordId);
      if (!member) {
        return NextResponse.json({ error: "Akun Discord Anda bukan anggota server tersebut" }, { status: 403 });
      }
    } else if (!(isAdminOrOwner && targetGuildId === configuredGuildId)) {
      return NextResponse.json({ error: "Diperlukan akun Discord terhubung untuk mengakses daftar anggota" }, { status: 403 });
    }

    const members = await fetchGuildMembers(targetGuildId);

    return NextResponse.json({
      members: members
        .filter((m) => !!m.user && !m.user.bot)
        .map((m) => ({
          id: m.user.id,
          username: m.nick ?? m.user.username,
          avatar: m.user.avatar ? `https://cdn.discordapp.com/avatars/${m.user.id}/${m.user.avatar}.png` : null,
          roles: m.roles || [],
        })),
    });
  } catch (err) {
    console.error("[Members]", err);
    return NextResponse.json({ error: "Gagal memuat anggota" }, { status: 500 });
  }
}
