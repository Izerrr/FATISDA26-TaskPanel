import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveDiscordTaskRoute, sendDiscordNotification } from "@/lib/discord";
import { formatWib } from "@/lib/datetime";
import { canManageTargetScope } from "@/lib/task-access";
import { Kelas, Prodi } from "@prisma/client";

const VALID_PRODIS = new Set<string>(Object.values(Prodi));
const VALID_KELAS = new Set<string>(Object.values(Kelas));

export const dynamic = "force-dynamic";

function maskString(str: string | null | undefined): string | null {
  if (!str) return null;
  if (str.length <= 8) return "****";
  return `${str.slice(0, 4)}••••${str.slice(-4)}`;
}

function maskUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname.slice(0, 20)}••••`;
  } catch {
    return maskString(url);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        discordId: true,
        username: true,
        roles: true,
        prodi: true,
        kelas: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
    }

    const isAdmin = user.roles.includes("ADMIN") || user.roles.includes("OWNER") || user.roles.includes("KETUA_ANGKATAN") || user.roles.includes("PJ_KELAS") || user.roles.includes("PJ_MATKUL");

    if (!isAdmin) {
      return NextResponse.json({ error: "Hanya Admin dan PJ yang dapat menjalankan simulasi notifikasi" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const rawProdi = typeof body?.prodi === "string" ? body.prodi.trim() : null;
    const rawKelas = typeof body?.kelas === "string" ? body.kelas.trim() : null;
    if (rawProdi && !VALID_PRODIS.has(rawProdi)) {
      return NextResponse.json({ error: "Program studi tidak valid" }, { status: 400 });
    }
    if (rawKelas && !VALID_KELAS.has(rawKelas)) {
      return NextResponse.json({ error: "Kelas tidak valid" }, { status: 400 });
    }

    const targetProdi = (rawProdi as Prodi | null) || user.prodi || "INFORMATIKA";
    const targetKelas = (rawKelas as Kelas | null) || user.kelas || "A";

    if (!canManageTargetScope(user, targetProdi, targetKelas)) {
      return NextResponse.json({ error: "Tidak memiliki izin simulasi untuk prodi/kelas tersebut" }, { status: 403 });
    }

    const customTitle = (typeof body?.title === "string" && body.title.trim() ? body.title.trim() : "Simulasi Pengujian Notifikasi Tugas").slice(0, 120);
    const customDescription = (
      typeof body?.description === "string" && body.description.trim()
        ? body.description.trim()
        : "Ini adalah pesan pengujian dari Admin Testing Environment untuk memastikan routing notifikasi Discord dan mention role berjalan dengan sempurna."
    ).slice(0, 500);
    const includePing = body?.includePing !== false;

    const guildId = process.env.DISCORD_GUILD_ID || "default-guild";
    const route = await resolveDiscordTaskRoute(guildId, targetProdi, targetKelas);
    const roleIdToMention = includePing ? route.roleIdToMention : null;
    const roleSource = includePing ? route.roleSource : "none";
    const taskChannelId = route.taskChannelId;

    // Resolusi Webhook URL
    const webhookUrl =
      (targetProdi && targetKelas ? process.env[`DISCORD_WEBHOOK_URL_${targetProdi}_${targetKelas}`] : null) ||
      (targetProdi ? process.env[`DISCORD_WEBHOOK_URL_${targetProdi}`] : null) ||
      (targetProdi === "INFORMATIKA_PSDKU_KEBUMEN" ? process.env.DISCORD_WEBHOOK_URL_PSDKU || process.env.DISCORD_WEBHOOK_URL_PSDKU_KEBUMEN : null) ||
      process.env.DISCORD_WEBHOOK_URL ||
      null;

    const hasBotToken = Boolean(process.env.DISCORD_BOT_TOKEN);
    let deliveryMethod = "NONE";

    if (taskChannelId && hasBotToken) {
      deliveryMethod = "BOT_REST_API";
    } else if (webhookUrl) {
      deliveryMethod = "WEBHOOK";
    }

    const prodiLabel = targetProdi.replace(/_/g, " ");

    const embedLines = [
      `### 🧪 ${customTitle}`,
      `> ${customDescription}\n`,
      `📚 **Mata Kuliah:** \`TEST101\` Mata Kuliah Pengujian`,
      `⏰ **Deadline:** ${formatWib(Date.now() + 2 * 86400000, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })} WIB`,
      `🏷️ **Tipe:** Tugas Kelas (${prodiLabel} ${targetKelas})`,
      `👤 **Penguji:** ${user.discordId ? `<@${user.discordId}> (${user.username})` : user.username}`,
      `⚙️ **Metode Pengiriman:** \`${deliveryMethod}\``,
    ];

    const result = await sendDiscordNotification(guildId, embedLines.join("\n"), {
      roleIdToMention,
      mentionText: `📢 [TEST SIMULASI] Notifikasi untuk ${prodiLabel} Kelas ${targetKelas}!`,
      prodi: targetProdi,
      kelas: targetKelas,
    });

    return NextResponse.json(
      {
        success: result.success,
        error: result.error,
        diagnostics: {
          targetProdi,
          targetKelas,
          deliveryMethod: result.method,
          httpStatus: result.status,
          channel: {
            configured: Boolean(taskChannelId),
            maskedId: maskString(taskChannelId),
            viaBot: Boolean(taskChannelId && hasBotToken),
          },
          webhook: {
            configured: Boolean(webhookUrl),
            maskedUrl: maskUrl(webhookUrl),
          },
          roleMention: {
            included: includePing,
            configured: Boolean(roleIdToMention),
            maskedRoleId: maskString(roleIdToMention),
            envSource: roleSource,
          },
          testedBy: user.username,
          timestamp: new Date().toISOString(),
        },
      },
      { status: result.success ? 200 : 400 },
    );
  } catch (error) {
    console.error("[POST /api/tasks/test-notify]", error);
    return NextResponse.json(
      {
        error: "Gagal menjalankan test pengiriman notifikasi",
      },
      { status: 500 },
    );
  }
}
