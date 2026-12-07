import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { Kelas, type Prisma, Prodi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { syncCurrentUser } from "@/lib/discord";
import { getAuthSecret } from "@/lib/auth-secret";
import { hasSuperManagerRole } from "@/lib/task-access";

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

    let user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
    }

    // Jika prodi belum terisi (throttled tiap 5 menit) atau ada permintaan sync eksplisit, jalankan sync Discord
    const targetDiscordId = user.discordId || (!userId.startsWith("google_") ? userId : null);
    const forceSync = req.nextUrl.searchParams.get("sync") === "true";
    const lastActiveAgeMs = user.lastActiveAt ? Date.now() - new Date(user.lastActiveAt).getTime() : Number.POSITIVE_INFINITY;
    if (targetDiscordId && (forceSync || (!user.prodi && lastActiveAgeMs > 5 * 60 * 1000))) {
      try {
        await syncCurrentUser(targetDiscordId);
        const refreshed = await prisma.user.findUnique({
          where: {
            id: userId,
          },
        });
        if (refreshed) user = refreshed;
      } catch (syncErr) {
        console.warn("[GET /api/me] Auto-sync profil gagal:", syncErr);
      }
    }

    // Perbarui status akses aplikasi dan aktivitas terakhir (throttled tiap 5 menit)
    const LAST_ACTIVE_THROTTLE_MS = 5 * 60 * 1000;
    const needsActiveUpdate =
      !user.hasAccessedApp ||
      !user.lastActiveAt ||
      Date.now() - new Date(user.lastActiveAt).getTime() > LAST_ACTIVE_THROTTLE_MS;

    if (needsActiveUpdate) {
      try {
        await prisma.user.update({
          where: { id: user.id },
          data: {
            hasAccessedApp: true,
            lastActiveAt: new Date(),
          },
        });
      } catch (activeErr) {
        console.warn("[GET /api/me] Gagal update lastActiveAt:", activeErr);
      }
    }

    return NextResponse.json({
      user,
    });
  } catch (error) {
    console.error("[GET /api/me]", error);

    return NextResponse.json({ error: "Gagal memuat profil" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    // Authentication Verification
    const token = await getToken({
      req,
      secret: getAuthSecret(),
    });

    const userId = (token?.userId ?? token?.discordId) as string | undefined;

    if (!userId) {
      return NextResponse.json({ error: "Belum masuk" }, { status: 401 });
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
    }
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
    }
    const body = rawBody as Record<string, unknown>;

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        roles: true,
        prodi: true,
        kelas: true,
        nim: true,
        email: true,
        discordRoles: true,
        discordAvatar: true,
        googleAvatar: true,
        avatar: true,
      },
    });
    if (!currentUser) {
      return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
    }

    const updateData: Prisma.UserUpdateInput = {};

    if (body.name !== undefined) {
      if (body.name === null || body.name === "") {
        updateData.name = null;
      } else if (typeof body.name === "string") {
        const cleanName = body.name.trim();
        if (cleanName.length < 2 || cleanName.length > 60) {
          return NextResponse.json({ error: "Nama lengkap harus antara 2 hingga 60 karakter." }, { status: 400 });
        }
        updateData.name = cleanName;
      } else {
        return NextResponse.json({ error: "Nama lengkap harus berupa teks." }, { status: 400 });
      }
    }

    if (body.username !== undefined) {
      if (typeof body.username !== "string") {
        return NextResponse.json({ error: "Username tidak valid." }, { status: 400 });
      }
      const cleanUsername = body.username.trim().toLowerCase().replace(/^@+/, "");
      if (!/^[a-z0-9_.-]{3,30}$/.test(cleanUsername)) {
        return NextResponse.json(
          { error: "Username harus 3-30 karakter (huruf kecil, angka, titik, strip, atau underscore)." },
          { status: 400 }
        );
      }

      const duplicate = await prisma.user.findFirst({
        where: {
          username: { equals: cleanUsername, mode: "insensitive" },
          NOT: { id: userId },
        },
        select: { id: true },
      });
      if (duplicate) {
        return NextResponse.json({ error: `Username @${cleanUsername} sudah digunakan oleh akun lain.` }, { status: 409 });
      }

      updateData.username = cleanUsername;
    }

    if (body.nim !== undefined) {
      if (body.nim === null || body.nim === "") {
        updateData.nim = null;
      } else if (typeof body.nim === "string") {
        const cleanNim = body.nim.trim().toUpperCase();
        if (cleanNim.length < 4 || cleanNim.length > 25 || !/^[A-Z0-9._-]+$/.test(cleanNim)) {
          return NextResponse.json({ error: "Format NIM tidak valid (4-25 karakter alfanumerik)." }, { status: 400 });
        }
        const duplicateNim = await prisma.user.findFirst({
          where: {
            nim: { equals: cleanNim, mode: "insensitive" },
            NOT: { id: userId },
          },
          select: { id: true },
        });
        if (duplicateNim) {
          return NextResponse.json({ error: `NIM ${cleanNim} sudah terdaftar pada akun lain.` }, { status: 409 });
        }
        updateData.nim = cleanNim;
      } else {
        return NextResponse.json({ error: "Format NIM tidak valid." }, { status: 400 });
      }
    }

    if (body.avatarSource !== undefined) {
      if (body.avatarSource === "discord" || body.avatarSource === "google") {
        updateData.avatarSource = body.avatarSource;
        if (body.avatarSource === "discord" && currentUser.discordAvatar) {
          updateData.avatar = currentUser.discordAvatar;
        } else if (body.avatarSource === "google" && currentUser.googleAvatar) {
          updateData.avatar = currentUser.googleAvatar;
        }
      } else {
        return NextResponse.json({ error: "Sumber foto profil tidak valid." }, { status: 400 });
      }
    }

    if (body.semester !== undefined) {
      if (typeof body.semester !== "number" || !Number.isInteger(body.semester) || body.semester < 1 || body.semester > 8) {
        return NextResponse.json({ error: "Semester harus berupa angka bulat antara 1 sampai 8." }, { status: 400 });
      }
      updateData.semester = body.semester;
    }

    const userRoles = (currentUser.roles ?? []).map(String);
    const isSuperManager = hasSuperManagerRole(userRoles);
    const isScopedManager = userRoles.includes("PJ_KELAS") || userRoles.includes("PJ_MATKUL");

    if (body.kelas !== undefined) {
      const validKelas = Object.values(Kelas) as string[];
      if (body.kelas !== null && (typeof body.kelas !== "string" || !validKelas.includes(body.kelas))) {
        return NextResponse.json({ error: "Pilihan kelas tidak valid." }, { status: 400 });
      }
      const nextKelas = body.kelas as Kelas | null;
      if (nextKelas !== currentUser.kelas) {
        const lockedByRoleOrProfile =
          !isSuperManager &&
          (isScopedManager ||
            (currentUser.discordRoles.length > 0 && currentUser.kelas !== null) ||
            (currentUser.prodi !== null && currentUser.kelas !== null));
        if (lockedByRoleOrProfile) {
          return NextResponse.json(
            { error: "Kelas sudah terkunci oleh peran atau profil saat ini. Hubungi Admin/PJ untuk perubahan kelas." },
            { status: 403 },
          );
        }
        updateData.kelas = nextKelas;
      }
    }

    if (body.prodi !== undefined) {
      const validProdi = Object.values(Prodi) as string[];
      if (body.prodi !== null && (typeof body.prodi !== "string" || !validProdi.includes(body.prodi))) {
        return NextResponse.json({ error: "Pilihan prodi tidak valid." }, { status: 400 });
      }
      const nextProdi = body.prodi as Prodi | null;
      if (nextProdi !== currentUser.prodi) {
        const lockedByRoleOrProfile =
          !isSuperManager &&
          (isScopedManager ||
            (currentUser.discordRoles.length > 0 && currentUser.prodi !== null) ||
            (currentUser.prodi !== null && currentUser.kelas !== null));
        if (lockedByRoleOrProfile) {
          return NextResponse.json(
            { error: "Program studi sudah terkunci oleh peran atau profil saat ini. Hubungi Admin untuk perubahan prodi." },
            { status: 403 },
          );
        }
        updateData.prodi = nextProdi;
      }
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ user: currentUser, unchanged: true });
    }

    // Update Database via Prisma
    const updatedUser = await prisma.user.update({
      where: {
        id: userId,
      },
      data: updateData,
    });

    return NextResponse.json({
      success: true,
      user: updatedUser,
    });
  } catch (error) {
    console.error("[PATCH /api/me]", error);
    return NextResponse.json({ error: "Gagal memperbarui profil" }, { status: 500 });
  }
}
