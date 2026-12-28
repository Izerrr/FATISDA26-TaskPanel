import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getAuthSecret } from "@/lib/auth-secret";
import { hasSuperManagerRole } from "@/lib/task-access";
import { sanitizeInternalHref } from "@/lib/url-safety";

export const dynamic = "force-dynamic";

const anonRateLimitMap = new Map<string, number>();

function getClientIpHash(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = req.headers.get("x-real-ip")?.trim();
  const raw = forwarded || realIp || "unknown";
  return createHash("sha256").update(`ftsd26-fb:${raw}`).digest("hex").slice(0, 24);
}

export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    const userId = (token?.userId ?? token?.discordId) as string | undefined;

    let user = null;
    if (userId) {
      user = await prisma.user.findUnique({ where: { id: userId } });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
    }
    const { category, message, pageUrl } = body;

    if (!message || typeof message !== "string" || !message.trim()) {
      return NextResponse.json({ error: "Pesan masukan atau laporan wajib diisi." }, { status: 400 });
    }
    if (message.trim().length > 2000) {
      return NextResponse.json({ error: "Pesan maksimal 2000 karakter." }, { status: 400 });
    }

    const validCategories = ["BUG", "JADWAL", "TUGAS", "FEATURE", "GENERAL"];
    const chosenCategory = typeof category === "string" && validCategories.includes(category) ? category : "GENERAL";
    const safePageUrl = typeof pageUrl === "string" && pageUrl.trim() ? sanitizeInternalHref(pageUrl.trim().slice(0, 200), "/dashboard") : null;
    const userAgent = req.headers.get("user-agent")?.slice(0, 240) || null;
    const ipHash = getClientIpHash(req);

    // Proteksi anti-spam / rate limit 30 detik (authenticated by user.id, anonymous by IP hash)
    const now = Date.now();
    const thirtySecondsAgo = new Date(now - 30 * 1000);
    if (user?.id) {
      const recentFeedback = await prisma.feedback.findFirst({
        where: {
          authorId: user.id,
          createdAt: { gte: thirtySecondsAgo },
        },
        select: { id: true },
      });
      if (recentFeedback) {
        return NextResponse.json(
          { error: "Mohon tunggu 30 detik sebelum mengirim masukan berikutnya." },
          { status: 429 },
        );
      }
    } else {
      const lastAnonTs = anonRateLimitMap.get(ipHash);
      if (lastAnonTs && now - lastAnonTs < 30 * 1000) {
        return NextResponse.json(
          { error: "Mohon tunggu 30 detik sebelum mengirim masukan berikutnya." },
          { status: 429 },
        );
      }
      if (anonRateLimitMap.size > 1000) {
        Array.from(anonRateLimitMap.entries()).forEach(([k, ts]) => {
          if (now - ts >= 60 * 1000) anonRateLimitMap.delete(k);
        });
      }
      anonRateLimitMap.set(ipHash, now);
    }

    const feedback = await prisma.feedback.create({
      data: {
        category: chosenCategory,
        message: message.trim(),
        authorId: user?.id ?? null,
        authorName: user?.username ?? (user?.email ? user.email.split("@")[0] : "Mahasiswa Anonim"),
        userAgent,
        pageUrl: safePageUrl,
        status: "OPEN",
      },
    });

    // Kirim notifikasi webhook Discord (jika terkonfigurasi & bukan preview/staging)
    const isPreviewEnv = process.env.VERCEL_ENV === "preview" || process.env.APP_ENV === "staging";
    const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
    if (webhookUrl && !isPreviewEnv) {
      try {
        const categoryLabels: Record<string, string> = {
          BUG: "🐛 Laporan Bug / Error",
          JADWAL: "📅 Koreksi Jadwal",
          TUGAS: "📋 Kendala Tugas",
          FEATURE: "💡 Usulan Fitur",
          GENERAL: "💬 Masukan Umum",
        };

        const embedPayload = {
          title: `[Feedback Closed Beta] ${categoryLabels[chosenCategory] || chosenCategory}`,
          description: message.trim().slice(0, 1500),
          color: chosenCategory === "BUG" ? 0xef4444 : chosenCategory === "FEATURE" ? 0x8b5cf6 : 0x1d4ed8,
          fields: [
            {
              name: "Pengirim",
              value: user ? `${user.username} (${user.prodi || "Prodi -"} ${user.kelas ? `Kelas ${user.kelas}` : ""})` : "Anonim",
              inline: true,
            },
            {
              name: "Halaman",
              value: safePageUrl ? `\`${safePageUrl}\`` : "Dashboard",
              inline: true,
            },
          ],
          timestamp: new Date().toISOString(),
        };

        await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({
            username: "FTSDUAENAM Feedback Bot",
            allowed_mentions: { parse: [] },
            embeds: [embedPayload],
          }),
        }).catch((err) => console.warn("[Feedback Webhook] warning:", err));
      } catch (webhookErr) {
        console.warn("[Feedback] Gagal forward ke webhook:", webhookErr);
      }
    }

    return NextResponse.json({ success: true, feedback }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/feedback]", error);
    return NextResponse.json({ error: "Gagal menyimpan masukan." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const userId = (token.userId ?? token.discordId) as string;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, roles: true } });
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    if (!hasSuperManagerRole(user.roles)) {
      return NextResponse.json({ error: "Forbidden: Hanya administrator yang dapat melihat laporan." }, { status: 403 });
    }

    const statusFilter = req.nextUrl.searchParams.get("status")?.trim().toUpperCase();
    const categoryFilter = req.nextUrl.searchParams.get("category")?.trim().toUpperCase();

    const whereClause: Record<string, string> = {};
    if (statusFilter === "OPEN" || statusFilter === "RESOLVED") {
      whereClause.status = statusFilter;
    }
    if (categoryFilter && ["BUG", "JADWAL", "TUGAS", "FEATURE", "GENERAL"].includes(categoryFilter)) {
      whereClause.category = categoryFilter;
    }

    const feedbacks = await prisma.feedback.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
      include: {
        author: {
          select: { id: true, username: true, avatar: true, prodi: true, kelas: true },
        },
      },
      take: 100,
    });

    return NextResponse.json({ feedbacks });
  } catch (error) {
    console.error("[GET /api/feedback]", error);
    return NextResponse.json({ error: "Gagal memuat masukan." }, { status: 500 });
  }
}
