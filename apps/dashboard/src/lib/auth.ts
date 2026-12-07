import type { NextAuthOptions } from "next-auth";
import type { User } from "@prisma/client";
import { decode } from "next-auth/jwt";
import DiscordProvider from "next-auth/providers/discord";
import GoogleProvider from "next-auth/providers/google";
import { prisma } from "./prisma";
import { fetchGuildMember, fetchUserGuilds, syncCurrentUser } from "./discord";
import { verifyLinkIntent } from "./link-token";
import { getAuthSecret } from "./auth-secret";
import { mergeUserAccountsTransaction } from "./user-merge";

async function resolveVerifiedSessionLinkUserId(): Promise<string | null> {
  try {
    const { cookies } = await import("next/headers");
    const cookieStore = cookies();
    const signedIntent = cookieStore.get("fatisda_link_intent")?.value;
    if (!signedIntent) return null;

    const secret = getAuthSecret();
    const linkUserId = verifyLinkIntent(signedIntent, secret);
    if (!linkUserId) return null;

    const rawSessionToken =
      cookieStore.get("__Secure-next-auth.session-token")?.value ??
      cookieStore.get("next-auth.session-token")?.value;
    if (!rawSessionToken) return null;

    const decodedSession = await decode({ token: rawSessionToken, secret });
    const activeUserId = (decodedSession?.userId ?? decodedSession?.discordId) as string | undefined;
    return activeUserId === linkUserId ? linkUserId : null;
  } catch {
    return null;
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    DiscordProvider({
      clientId: process.env.DISCORD_CLIENT_ID || "",
      clientSecret: process.env.DISCORD_CLIENT_SECRET || "",
      issuer: "https://discord.com",
      authorization: {
        params: {
          scope: "identify guilds email",
        },
      },
    }),
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      authorization: {
        params: {
          prompt: "select_account",
        },
      },
    }),
  ],

  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60, // 24 jam (daily reset jika tidak ada aktivitas)
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },

  events: {
    async signOut() {
      try {
        const { cookies } = await import("next/headers");
        cookies().delete("fatisda_link_intent");
      } catch {}
    },
  },

  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider === "google") {
        const googleProfile = profile as { email?: string; email_verified?: boolean } | undefined;
        const email = googleProfile?.email?.toLowerCase();
        const isVerified = googleProfile?.email_verified === true;
        if (!email || !isVerified || !email.endsWith("@student.uns.ac.id")) {
          return "/login?error=invalid_domain";
        }
      }

      if (account?.provider === "discord") {
        const discordId = account.providerAccountId;
        const configuredGuildId = process.env.DISCORD_GUILD_ID?.trim();
        const candidateGuildIds = configuredGuildId
          ? [configuredGuildId]
          : ["1547427568599302287", "1509522755928985622"];

        // 1. Cek via Bot API (paling akurat)
        let isMember = false;
        for (const gid of candidateGuildIds) {
          const member = await fetchGuildMember(gid, discordId);
          if (member) {
            isMember = true;
            break;
          }
        }

        // 2. Fallback via User OAuth Access Token jika Bot API tidak menemukan / rate limit
        if (!isMember && account.access_token) {
          try {
            const guilds = await fetchUserGuilds(account.access_token);
            if (guilds.length > 0 && guilds.some((g) => candidateGuildIds.includes(g.id))) {
              isMember = true;
            }
          } catch (err) {
            console.warn("[NextAuth signIn] Fallback fetchUserGuilds error:", err);
          }
        }

        if (!isMember) {
          return "/login?error=not_in_guild";
        }
      }

      return true;
    },

    async jwt({ token, account, profile }) {
      if (account && profile) {
        const linkUserId = await resolveVerifiedSessionLinkUserId();

        if (account.provider === "google") {
          const googleAccountId = account.providerAccountId;
          const googleProfile = profile as { email?: string; name?: string; picture?: string };
          const email = (googleProfile.email ?? "").toLowerCase();
          const emailPrefix = email.split("@")[0].toLowerCase();
          const nim = emailPrefix.toUpperCase();
          const googleDisplayName = googleProfile.name ?? nim;
          const avatar = googleProfile.picture ?? null;
          const tempGoogleId = `google_${googleAccountId}`;

          // 1. Cek apakah ada target user dari linking cookie yang terikat ke sesi aktif
          let targetUser: User | null = null;
          if (linkUserId) {
            const candidateTarget = await prisma.user.findUnique({
              where: { id: linkUserId },
            });
            const hasConflictingProvider =
              Boolean(candidateTarget?.googleId && candidateTarget.googleId !== googleAccountId) ||
              Boolean(candidateTarget?.email && candidateTarget.email.toLowerCase() !== email);

            if (candidateTarget && !hasConflictingProvider) {
              const otherOwner = await prisma.user.findFirst({
                where: {
                  id: { notIn: [candidateTarget.id, tempGoogleId] },
                  OR: [{ googleId: googleAccountId }, { email }],
                },
                select: { id: true },
              });
              if (!otherOwner) {
                targetUser = candidateTarget;
              }
            }
          }

          // 2. Jika tidak ada linking cookie valid, cari apakah user ini sudah pernah ditautkan
          if (!targetUser) {
            targetUser = await prisma.user.findFirst({
              where: {
                OR: [
                  { googleId: googleAccountId },
                  { email: email },
                  { id: tempGoogleId },
                ],
              },
            });
          }

          if (targetUser) {
            // Tautkan Google ID & Email ke user yang ditemukan secara atomik
            if (tempGoogleId !== targetUser.id) {
              try {
                await mergeUserAccountsTransaction(tempGoogleId, targetUser.id);
              } catch (migrateErr) {
                console.warn("[NextAuth] Gagal migrasi tugas temp google user:", migrateErr);
              }
            }

            const useGoogleAvatar = targetUser.avatarSource === "google" || !targetUser.avatar;
            const updatedUser = await prisma.user.update({
              where: { id: targetUser.id },
              data: {
                googleId: googleAccountId,
                email,
                nim: targetUser.nim ?? nim,
                name: targetUser.name ?? googleDisplayName,
                googleAvatar: avatar,
                avatar: useGoogleAvatar ? (avatar ?? targetUser.avatar) : targetUser.avatar,
                hasAccessedApp: true,
                lastLoginAt: new Date(),
                lastActiveAt: new Date(),
              },
            });

            token.userId = updatedUser.id;
            token.discordId = updatedUser.discordId ?? undefined;
            token.provider = updatedUser.discordId ? "discord" : "google";
            token.email = email;
            token.nim = updatedUser.nim ?? nim;
            token.username = updatedUser.name ?? updatedUser.username;
            token.avatar = updatedUser.avatar;
            token.roles = updatedUser.roles;
            token.prodi = updatedUser.prodi;
            token.kelas = updatedUser.kelas;
          } else {
            // Akun Google baru murni
            await prisma.user.create({
              data: {
                id: tempGoogleId,
                provider: "google",
                googleId: googleAccountId,
                email,
                nim,
                name: googleDisplayName,
                username: emailPrefix,
                avatar,
                googleAvatar: avatar,
                avatarSource: "google",
                roles: ["STUDENT"],
                discordRoles: [],
                hasAccessedApp: true,
                lastLoginAt: new Date(),
                lastActiveAt: new Date(),
              },
            });

            token.userId = tempGoogleId;
            token.discordId = undefined;
            token.provider = "google";
            token.email = email;
            token.nim = nim;
            token.username = googleDisplayName;
            token.avatar = avatar;
            token.roles = ["STUDENT"];
            token.prodi = null;
            token.kelas = null;
          }

          try {
            const { cookies } = await import("next/headers");
            cookies().delete("fatisda_link_intent");
          } catch {}
        } else {
          // Discord provider
          const discordId = account.providerAccountId;
          const discordProfile = profile as { username?: string; image_url?: string; avatar?: string };

          const username = discordProfile.username ?? "pengguna";
          const avatar = discordProfile.image_url ?? discordProfile.avatar ?? null;

          token.provider = "discord";
          token.userId = discordId;
          token.discordId = discordId;
          token.username = username;
          token.avatar = avatar;
          token.accessToken = account.access_token;
          token.refreshToken = account.refresh_token;
          token.accessTokenExpires = account.expires_at ? account.expires_at * 1000 : Date.now() + 604800 * 1000;

          /*
           * Sync role, prodi, kelas, dan Discord roles ke database.
           */
          try {
            await syncCurrentUser(discordId);
          } catch (syncErr) {
            console.warn("[NextAuth jwt] Gagal sinkronisasi data user Discord:", syncErr);
          }

          // Pastikan record Discord dasar tersedia bila Bot API sempat gagal saat login
          let discordUser = await prisma.user.findFirst({
            where: { OR: [{ id: discordId }, { discordId }] },
          });
          if (!discordUser) {
            discordUser = await prisma.user.create({
              data: {
                id: discordId,
                discordId,
                discordUsername: username,
                discordAvatar: avatar,
                avatarSource: "discord",
                name: username,
                username,
                avatar,
                roles: ["STUDENT"],
                discordRoles: [],
                hasAccessedApp: true,
                lastLoginAt: new Date(),
                lastActiveAt: new Date(),
              },
            });
          }

          // Cek apakah ada linking cookie terverifikasi dari user google yang sedang aktif
          let targetUser: User | null = null;
          if (linkUserId && linkUserId !== discordUser.id) {
            const candidateGoogle = await prisma.user.findUnique({
              where: { id: linkUserId },
            });
            const discordHasConflictingGoogle =
              Boolean(discordUser.googleId && candidateGoogle?.googleId && discordUser.googleId !== candidateGoogle.googleId) ||
              Boolean(discordUser.email && candidateGoogle?.email && discordUser.email.toLowerCase() !== candidateGoogle.email.toLowerCase());

            if (candidateGoogle && candidateGoogle.id.startsWith("google_") && !discordHasConflictingGoogle) {
              targetUser = candidateGoogle;
            }
          }

          if (targetUser) {
            // Gabungkan user Google ke Discord secara atomik (akun Discord jadi id utama)
            try {
              const { googleId, email, nim, googleAvatar, name: googleName } = targetUser;

              await mergeUserAccountsTransaction(targetUser.id, discordUser.id, {
                discordId,
                discordUsername: username,
                discordAvatar: avatar,
                googleId: googleId ?? undefined,
                email: email ?? undefined,
                nim: nim ?? undefined,
                googleAvatar: googleAvatar ?? undefined,
                name: discordUser.name ?? googleName ?? undefined,
              });
            } catch (mergeErr) {
              console.warn("[NextAuth] Gagal merge google user ke discord:", mergeErr);
            }
          } else {
            await prisma.user.update({
              where: { id: discordUser.id },
              data: {
                discordId,
                discordUsername: username,
                discordAvatar: avatar,
                hasAccessedApp: true,
                lastLoginAt: new Date(),
                lastActiveAt: new Date(),
              },
            });
          }

          /*
           * Ambil data terbaru setelah sync supaya JWT memiliki informasi role terbaru.
           */
          const user = await prisma.user.findUnique({
            where: {
              id: discordUser.id,
            },
          });

          token.userId = user?.id ?? discordUser.id;
          token.username = user?.name ?? user?.username ?? username;
          token.avatar = user?.avatar ?? avatar;
          token.roles = user?.roles ?? ["STUDENT"];
          token.prodi = user?.prodi ?? null;
          token.kelas = user?.kelas ?? null;
          token.email = user?.email ?? null;
          token.nim = user?.nim ?? null;

          try {
            const { cookies } = await import("next/headers");
            cookies().delete("fatisda_link_intent");
          } catch {}
        }
      }

      // Refresh Discord OAuth2 token jika telah kedaluwarsa (hanya jika provider discord)
      const discordClientId = process.env.DISCORD_CLIENT_ID?.trim();
      const discordClientSecret = process.env.DISCORD_CLIENT_SECRET?.trim();
      if (
        token.provider === "discord" &&
        typeof token.accessTokenExpires === "number" &&
        Date.now() > token.accessTokenExpires &&
        typeof token.refreshToken === "string" &&
        discordClientId &&
        discordClientSecret
      ) {
        try {
          const response = await fetch("https://discord.com/api/v10/oauth2/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: discordClientId,
              client_secret: discordClientSecret,
              grant_type: "refresh_token",
              refresh_token: token.refreshToken,
            }),
            signal: AbortSignal.timeout(10000),
          });

          if (response.ok) {
            const refreshed = await response.json();
            if (refreshed.access_token) {
              token.accessToken = refreshed.access_token;
              token.refreshToken = refreshed.refresh_token ?? token.refreshToken;
              token.accessTokenExpires = Date.now() + (refreshed.expires_in ?? 604800) * 1000;
            }
          } else {
            token.refreshToken = undefined;
            token.accessTokenExpires = undefined;
          }
        } catch (err) {
          console.error("[NextAuth] Failed to refresh Discord access token", err);
        }
      }

      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.userId ?? token.discordId ?? "") as string;
        session.user.name = token.username ?? null;
        session.user.image = token.avatar ?? null;
        session.user.provider = token.provider ?? "discord";
        session.user.email = token.email ?? session.user.email;
        session.user.nim = token.nim ?? null;
      }

      return session;
    },
  },

  secret: getAuthSecret(),

  logger: {
    error(code, metadata) {
      console.error("[NextAuth Error]", code, metadata);
    },
    warn(code) {
      console.warn("[NextAuth Warn]", code);
    },
  },
};
