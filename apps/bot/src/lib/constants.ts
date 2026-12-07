export const BRAND_COLOR = "#1d4ed8" as const;

export const APP_URL = (
  process.env.APP_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://taskpanel.ftsduaenam.web.id"
).replace(/\/+$/, "");

// Hosted statically from the dashboard public assets so Discord embed icons never expire.
export const AUTHOR_ICON = `${APP_URL}/icons/icon-192.png`;

export const FOOTER_ICON = `${APP_URL}/icons/icon-192.png`;

export const BOT_VERSION = "4.0.0" as const;

export const APP_VERSION_LABEL = "TaskPanel v4.0" as const;

export const FOOTER_TEXT = "FTSDUAENAM Assistant • v4.0" as const;

export const AUTHOR_NAME = "FTSDUAENAM Assistant" as const;
