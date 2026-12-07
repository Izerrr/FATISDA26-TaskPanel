import crypto from "crypto";

export function signLinkIntent(userId: string, secret: string): string {
  const cleanUserId = userId.trim();
  if (!cleanUserId || cleanUserId.includes(":") || !secret) {
    throw new Error("Invalid link intent parameters");
  }
  const expiresAt = Date.now() + 5 * 60 * 1000; // Valid for 5 minutes
  const payload = `${cleanUserId}:${expiresAt}`;
  const hmac = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}:${hmac}`;
}

export function verifyLinkIntent(tokenString: string, secret: string): string | null {
  try {
    if (!tokenString || !secret) return null;
    const parts = tokenString.split(":");
    if (parts.length !== 3) return null;

    const [userId, expiresAtStr, receivedHmac] = parts;
    if (!userId || !/^\d{10,16}$/.test(expiresAtStr) || !/^[0-9a-f]{64}$/i.test(receivedHmac)) {
      return null;
    }

    const payload = `${userId}:${expiresAtStr}`;
    const expectedHmac = crypto.createHmac("sha256", secret).update(payload).digest("hex");

    const receivedBuf = Buffer.from(receivedHmac, "hex");
    const expectedBuf = Buffer.from(expectedHmac, "hex");

    if (receivedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(receivedBuf, expectedBuf)) {
      return null;
    }

    const expiresAt = Number(expiresAtStr);
    if (!Number.isSafeInteger(expiresAt) || Date.now() > expiresAt) {
      return null;
    }

    return userId;
  } catch (err) {
    console.warn("[verifyLinkIntent] Verification failed:", err);
    return null;
  }
}
