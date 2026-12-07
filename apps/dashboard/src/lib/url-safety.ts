export interface VaultExtraLinkInput {
  id?: unknown;
  title?: unknown;
  url?: unknown;
  type?: unknown;
  description?: unknown;
}

export type SanitizedVaultExtraLink = {
  id: string;
  title: string;
  url: string;
  type: "DRIVE" | "MODULE" | "SYLLABUS" | "COMMUNITY" | "OTHER";
  description?: string;
};

const VALID_EXTRA_LINK_TYPES = new Set([
  "DRIVE",
  "MODULE",
  "SYLLABUS",
  "COMMUNITY",
  "OTHER",
]);

/**
 * Normalizes a user-supplied URL and ensures only http: / https: protocols are allowed.
 * Rejects dangerous schemes such as javascript:, data:, or vbscript:.
 */
export function normalizeSafeHttpUrl(url?: string | null): string | null {
  if (typeof url !== "string") {
    return null;
  }

  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }

  // Reject explicit non-HTTP(S) URI schemes (e.g. javascript:, data:, file:)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  // Reject protocol-relative URLs or control characters
  if (trimmed.startsWith("//") || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    // Reject embedded userinfo credentials (e.g. https://drive.google.com@evil.example)
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function isDisallowedPrivateHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal" ||
    !host.includes(".")
  ) {
    return true;
  }

  // IPv4 literal check
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((v) => Number.parseInt(v, 10));
    if (octets.some((n) => Number.isNaN(n) || n > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  // IPv6 literal / mapped address check (host contains colon)
  if (host.includes(":")) {
    if (
      host === "::" ||
      host === "::1" ||
      host.startsWith("fe80:") ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("::ffff:")
    ) {
      return true;
    }
    return true;
  }

  return false;
}

/**
 * Validates Web Push endpoints strictly: requires https:, no userinfo, and no loopback/private/link-local hosts.
 */
export function normalizeSafePushEndpointUrl(url?: string | null): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048 || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (isDisallowedPrivateHost(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Normalizes navigation paths to safe same-origin internal paths (`/...`), preventing open redirects & script URIs.
 */
export function sanitizeInternalHref(href?: string | null, fallback = "/dashboard"): string {
  if (typeof href !== "string") return fallback;
  const trimmed = href.trim();
  if (!trimmed || /[\u0000-\u001F\u007F\\]/.test(trimmed)) {
    return fallback;
  }

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  if (typeof window !== "undefined") {
    try {
      const parsed = new URL(trimmed, window.location.origin);
      if (parsed.origin === window.location.origin && (parsed.protocol === "https:" || parsed.protocol === "http:")) {
        return `${parsed.pathname}${parsed.search}${parsed.hash}` || fallback;
      }
    } catch {
      return fallback;
    }
  }

  return fallback;
}

export function isValidGoogleSheetId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{10,120}$/.test(value.trim());
}

export function isValidGoogleSheetGid(value: unknown): value is string {
  return typeof value === "string" && /^\d{1,20}$/.test(value.trim());
}

/**
 * Validates and sanitizes Course Vault extraLinks payloads before storage.
 */
export function sanitizeVaultExtraLinks(rawLinks: unknown): SanitizedVaultExtraLink[] {
  if (!Array.isArray(rawLinks)) {
    return [];
  }

  const sanitized: SanitizedVaultExtraLink[] = [];
  const usedIds = new Set<string>();
  const MAX_EXTRA_LINKS = 25;

  for (const item of rawLinks) {
    if (sanitized.length >= MAX_EXTRA_LINKS) {
      break;
    }
    if (!item || typeof item !== "object") {
      continue;
    }

    const raw = item as VaultExtraLinkInput;
    const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 120) : "";
    const safeUrl = normalizeSafeHttpUrl(typeof raw.url === "string" ? raw.url : null);

    if (!title || !safeUrl) {
      continue;
    }

    const rawType = typeof raw.type === "string" ? raw.type.toUpperCase() : "OTHER";
    const type = (
      VALID_EXTRA_LINK_TYPES.has(rawType) ? rawType : "OTHER"
    ) as SanitizedVaultExtraLink["type"];

    let id =
      typeof raw.id === "string" && raw.id.trim()
        ? raw.id.trim().slice(0, 64)
        : `link-${sanitized.length + 1}`;
    let dedupeCounter = sanitized.length + 1;
    while (usedIds.has(id)) {
      dedupeCounter += 1;
      id = `link-${dedupeCounter}`;
    }
    usedIds.add(id);

    const description =
      typeof raw.description === "string" && raw.description.trim()
        ? raw.description.trim().slice(0, 240)
        : undefined;

    sanitized.push({
      id,
      title,
      url: safeUrl,
      type,
      ...(description ? { description } : {}),
    });
  }

  return sanitized;
}
