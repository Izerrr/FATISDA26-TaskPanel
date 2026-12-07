import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { signLinkIntent } from "@/lib/link-token";
import { getAuthSecret } from "@/lib/auth-secret";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const secret = getAuthSecret();
    const token = await getToken({
      req,
      secret,
    });

    const userId = (token?.userId ?? token?.discordId) as string | undefined;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized. Sesi login aktif diperlukan untuk menautkan akun." }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      return NextResponse.json({ error: "Akun tidak ditemukan" }, { status: 404 });
    }

    const signedToken = signLinkIntent(user.id, secret);

    const response = NextResponse.json({ success: true });

    response.cookies.set("fatisda_link_intent", signedToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 300, // 5 menit
    });

    return response;
  } catch (error) {
    console.error("[POST /api/auth/link-intent]", error);
    return NextResponse.json({ error: "Gagal membuat sesi penautan akun" }, { status: 500 });
  }
}
