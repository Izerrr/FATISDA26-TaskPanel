import { isValidGoogleSheetGid, isValidGoogleSheetId } from "./url-safety";

const ALLOWED_GOOGLE_HOSTS = new Set(["docs.google.com", "drive.google.com"]);
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MiB

function isAllowedGoogleHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return ALLOWED_GOOGLE_HOSTS.has(host) || host.endsWith(".googleusercontent.com");
}

function validateAllowedGoogleUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("URL eksternal Google Sheets harus menggunakan HTTPS.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("URL Google Sheets tidak boleh memuat kredensial.");
  }
  if (!isAllowedGoogleHost(parsed.hostname)) {
    throw new Error(`Host tidak diizinkan untuk pengambilan Google Sheets: ${parsed.hostname}`);
  }
  return parsed.toString();
}

async function readTextWithLimit(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      throw new Error("Ukuran respons Google Sheets melebihi batas maksimal 5 MB.");
    }
    return text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("Ukuran respons Google Sheets melebihi batas maksimal 5 MB.");
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(merged);
}

/**
 * Fetches text content strictly from validated Google Sheets/Drive/UserContent URLs
 * with manual redirect host validation, timeout, and size cap to prevent SSRF & memory DoS.
 */
export async function fetchAllowedGoogleUrlText(
  initialUrl: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; ok: boolean; text: string }> {
  let currentUrl = validateAllowedGoogleUrl(initialUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(currentUrl, {
      cache: "no-store",
      redirect: "manual",
      headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error(`Redirect tanpa Location header (HTTP ${response.status}).`);
      }
      currentUrl = validateAllowedGoogleUrl(new URL(location, currentUrl).toString());
      continue;
    }

    const text = await readTextWithLimit(response, MAX_RESPONSE_BYTES);
    return { status: response.status, ok: response.ok, text };
  }

  throw new Error("Terlalu banyak redirect saat mengambil data Google Sheets.");
}

export function buildGoogleSheetCsvExportUrl(spreadsheetId: string, gid = "0"): string {
  const cleanId = spreadsheetId.trim();
  const cleanGid = (gid || "0").trim();
  if (!isValidGoogleSheetId(cleanId)) {
    throw new Error("Format Spreadsheet ID Google Sheets tidak valid.");
  }
  if (!isValidGoogleSheetGid(cleanGid)) {
    throw new Error("Format GID tab Google Sheets tidak valid.");
  }
  const params = new URLSearchParams({
    format: "csv",
    gid: cleanGid,
  });
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(cleanId)}/export?${params.toString()}`;
}
