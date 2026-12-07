import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { fetchGuildDetails, fetchUserGuilds, isValidDiscordSnowflake, syncGuildMembers } from "@/lib/discord";
import { getAuthSecret } from "@/lib/auth-secret";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const token = await getToken({
      req,
      secret: getAuthSecret(),
    });

    const userId = (token?.userId ?? token?.discordId) as string | undefined;
    if (!userId) {
      return NextResponse.json(
        { error: "Belum masuk" },
        { status: 401 }
      );
    }

    const targetGuildId = params.id?.trim();
    if (!isValidDiscordSnowflake(targetGuildId)) {
      return NextResponse.json(
        { error: "ID server Discord tidak valid" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { roles: true },
    });

    const isAdminOrOwner = Boolean(user?.roles.some((r) => ["ADMIN", "OWNER"].includes(r)));
    if (!isAdminOrOwner) {
      return NextResponse.json(
        { error: "Akses ditolak. Hanya Admin atau Owner yang dapat menyinkronkan seluruh anggota server." },
        { status: 403 }
      );
    }

    const configuredGuildId = process.env.DISCORD_GUILD_ID?.trim() || "1547427568599302287";

    let syncedGuild = {
      id: targetGuildId,
      name: "FTSDUAENAM UNS",
      icon: null as string | null,
    };

    if (token?.accessToken) {
      const guilds = await fetchUserGuilds(token.accessToken as string);
      const guild = guilds.find((item) => item.id === targetGuildId);
      let permissionsBig = BigInt(0);
      try {
        permissionsBig = BigInt(guild?.permissions || "0");
      } catch {
        permissionsBig = BigInt(0);
      }
      const manageOrAdminMask = BigInt(0x28);
      const zeroBigInt = BigInt(0);
      const canManageGuild = Boolean(
        guild &&
          (guild.id === configuredGuildId ||
            guild.owner ||
            (permissionsBig & manageOrAdminMask) !== zeroBigInt),
      );

      if (!guild || !canManageGuild) {
        return NextResponse.json(
          { error: "Tidak memiliki izin mengelola server tersebut" },
          { status: 403 }
        );
      }

      syncedGuild = {
        id: guild.id,
        name: guild.name,
        icon: guild.icon
          ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png`
          : null,
      };
    } else if (targetGuildId === configuredGuildId) {
      const existingGuild = await prisma.guild.findUnique({
        where: { id: targetGuildId },
      });
      const botGuild = existingGuild ? null : await fetchGuildDetails(targetGuildId).catch(() => null);
      syncedGuild = {
        id: targetGuildId,
        name: existingGuild?.name ?? botGuild?.name ?? "FTSDUAENAM UNS",
        icon: existingGuild?.icon ?? (botGuild?.icon ? `https://cdn.discordapp.com/icons/${botGuild.id}/${botGuild.icon}.png` : null),
      };
    } else {
      return NextResponse.json(
        { error: "Sinkronisasi tanpa token Discord hanya diizinkan pada server utama" },
        { status: 403 }
      );
    }

    await prisma.guild.upsert({
      where: { id: syncedGuild.id },
      create: syncedGuild,
      update: {
        name: syncedGuild.name,
        icon: syncedGuild.icon,
      },
    });

    const members = await syncGuildMembers(syncedGuild.id);

    return NextResponse.json({
      ok: true,
      guild: syncedGuild,
      syncedMembers: members.length,
    });
  } catch (error) {
    console.error("[POST /api/guilds/:id/sync]", error);
    return NextResponse.json(
      { error: "Gagal melakukan sinkronisasi guild" },
      { status: 500 }
    );
  }
}
