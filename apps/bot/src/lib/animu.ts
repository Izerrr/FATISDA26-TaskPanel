export type AnimuEndpoint = "hug" | "pat" | "wink" | "punch" | "cuddle" | "slap" | "wave" | "smile" | "happy";

export interface AnimuReactionResult {
  url: string;
  animeName?: string;
}

const OTAKU_REACTIONS = new Set<AnimuEndpoint>(["hug", "pat", "wink", "punch", "cuddle", "slap", "wave", "smile", "happy"]);

/**
 * Fetches a random anime reaction GIF from nekos.best v2 with automatic
 * fallback to api.otakugifs.xyz (replacing the deprecated some-random-api.com).
 */
export async function fetchAnimuReaction(endpoint: AnimuEndpoint): Promise<AnimuReactionResult | null> {
  try {
    const res = await fetch(`https://nekos.best/api/v2/${endpoint}`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        results?: Array<{ url?: string; anime_name?: string }>;
      };
      const item = data.results?.[0];
      if (item?.url) {
        return { url: item.url, animeName: item.anime_name };
      }
    }
  } catch {
    // Fallback below
  }

  if (!OTAKU_REACTIONS.has(endpoint)) return null;

  try {
    const res = await fetch(`https://api.otakugifs.xyz/gif?reaction=${endpoint}`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = (await res.json()) as { url?: string };
      if (data.url) {
        return { url: data.url };
      }
    }
  } catch {
    // Both providers unreachable
  }

  return null;
}

/** Backwards-compatible wrapper returning only the reaction GIF URL. */
export async function fetchAnimuGif(endpoint: AnimuEndpoint): Promise<string | null> {
  const result = await fetchAnimuReaction(endpoint);
  return result?.url ?? null;
}
