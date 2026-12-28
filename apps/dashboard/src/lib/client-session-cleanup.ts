"use client";

import { signOut } from "next-auth/react";

const USER_SCOPED_STORAGE_KEYS = [
  "fatisda_last_activity_ts",
  "fatisda_exam_readiness_v1",
  "taskpanel_browser_notified_ids",
  "taskpanel_deadline_notified_keys",
  "if26-taskpanel:selected-guild",
  "fatisda_announcements_last_seen",
  "fatisda_announcement_last_read",
];

const USER_SCOPED_STORAGE_PREFIXES = [
  "fatisda_sched_cache_",
  "fatisda_exam_cache_",
];

export function clearClientUserCaches() {
  if (typeof window === "undefined") return;

  try {
    for (const key of USER_SCOPED_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }

    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && USER_SCOPED_STORAGE_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors in private browsing mode
  }

  try {
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_CACHE" });
    }
    if ("caches" in window) {
      void window.caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((key) => key.startsWith("fatisda-") || key.startsWith("ftsd26-"))
              .map((key) => window.caches.delete(key)),
          ),
        )
        .catch(() => {});
    }
  } catch {
    // Ignore service worker / cache errors
  }
}

export async function signOutAndCleanup(callbackUrl = "/login") {
  clearClientUserCaches();
  await signOut({ callbackUrl });
}
