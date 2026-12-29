import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasSuperManagerRole } from "@/lib/task-access";
import {
  BOT_CONTROL_CONFIG_KEY,
  BOT_HEARTBEAT_KEY,
  DEFAULT_BOT_CONTROL_CONFIG,
  sanitizeBotControlConfig,
  type BotHeartbeat,
} from "@/lib/bot-control";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 }) };
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, roles: true },
  });
  if (!user || !hasSuperManagerRole(user.roles)) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: "Akses khusus Admin/Owner." }, { status: 403 }) };
  }
  return { ok: true as const, userId: user.id };
}

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (!auth.ok) return auth.response;

    const [cfgRow, hbRow] = await Promise.all([
      prisma.systemSetting.findUnique({ where: { key: BOT_CONTROL_CONFIG_KEY } }),
      prisma.systemSetting.findUnique({ where: { key: BOT_HEARTBEAT_KEY } }),
    ]);

    const config = cfgRow?.value
      ? sanitizeBotControlConfig(JSON.parse(cfgRow.value))
      : DEFAULT_BOT_CONTROL_CONFIG;

    let heartbeat: BotHeartbeat | null = null;
    if (hbRow?.value) {
      try {
        heartbeat = JSON.parse(hbRow.value) as BotHeartbeat;
      } catch {
        heartbeat = null;
      }
    }

    return NextResponse.json({ success: true, config, heartbeat });
  } catch (error) {
    console.error("[GET /api/admin/bot-control]", error);
    return NextResponse.json({ success: false, error: "Gagal memuat kontrol bot." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await requireAdmin();
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Payload tidak valid." }, { status: 400 });
    }

    const clean = sanitizeBotControlConfig(body.config ?? body);

    await prisma.systemSetting.upsert({
      where: { key: BOT_CONTROL_CONFIG_KEY },
      create: {
        key: BOT_CONTROL_CONFIG_KEY,
        value: JSON.stringify(clean),
        description: "Konfigurasi Bot Control Plane (mode libur, notifier, presence, fitur)",
        updatedById: auth.userId,
      },
      update: {
        value: JSON.stringify(clean),
        updatedById: auth.userId,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Konfigurasi bot disimpan. Bot VPS otomatis memuat ulang dalam ±1–2 menit tanpa perlu restart.",
      config: clean,
    });
  } catch (error) {
    console.error("[PUT /api/admin/bot-control]", error);
    return NextResponse.json({ success: false, error: "Gagal menyimpan kontrol bot." }, { status: 500 });
  }
}
