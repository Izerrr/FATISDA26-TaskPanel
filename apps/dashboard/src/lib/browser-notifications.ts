import type { Task } from "@/types";
import { formatCourseCode } from "./course-code";
import { sanitizeInternalHref } from "./url-safety";

const ENABLED_STORAGE_KEY = "taskpanel_browser_notif_enabled";
const NOTIFIED_IDS_KEY = "taskpanel_browser_notified_ids";
const DEADLINE_KEYS_KEY = "taskpanel_deadline_notified_keys";

export interface BrowserNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  href?: string;
}

export interface DueReminderCandidate {
  key: string;
  taskId: string;
  tier: "H-24" | "H-6" | "H-1";
  title: string;
  body: string;
  href: string;
}

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getBrowserNotificationPermission(): NotificationPermission | "unsupported" {
  if (!isBrowserNotificationSupported()) return "unsupported";
  return Notification.permission;
}

export function getBrowserNotificationEnabled(): boolean {
  if (!isBrowserNotificationSupported()) return false;
  try {
    const saved = localStorage.getItem(ENABLED_STORAGE_KEY);
    if (saved === "false") return false;
    if (saved === "true") return true;
  } catch {}
  return Notification.permission === "granted";
}

export function setBrowserNotificationEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ENABLED_STORAGE_KEY, String(enabled));
  } catch {}
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!isBrowserNotificationSupported()) return "unsupported";
  const perm = await Notification.requestPermission();
  if (perm === "granted") {
    setBrowserNotificationEnabled(true);
  }
  return perm;
}

export async function showBrowserNotification(
  payload: BrowserNotificationPayload,
  forceWhenGranted = false,
): Promise<boolean> {
  if (!isBrowserNotificationSupported()) return false;
  if (Notification.permission !== "granted") return false;
  if (!forceWhenGranted && !getBrowserNotificationEnabled()) return false;

  const targetHref = sanitizeInternalHref(payload.href, "/dashboard");
  const tag = payload.tag || "ftsduaenam-notif";

  // Prefer ServiceWorkerRegistration.showNotification so Android Chrome displays native notifications reliably
  if ("serviceWorker" in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(payload.title, {
          body: payload.body,
          icon: "/icons/icon-192.png",
          badge: "/icons/icon-192.png",
          tag,
          data: { href: targetHref },
        });
        return true;
      }
    } catch {
      // Fallback to window Notification below
    }
  }

  try {
    const notif = new Notification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      tag,
    });
    notif.onclick = () => {
      window.focus();
      window.location.assign(targetHref);
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function loadStoredKeySet(storageKey: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function saveStoredKeyList(storageKey: string, keys: string[], maxItems = 120): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = keys.slice(-maxItems);
    localStorage.setItem(storageKey, JSON.stringify(trimmed));
  } catch {}
}

export { NOTIFIED_IDS_KEY, DEADLINE_KEYS_KEY };

/**
 * Pure helper returning approaching deadline alerts (H-24, H-6, H-1) for non-DONE tasks.
 */
export function collectDueSoonReminders(
  tasks: Pick<Task, "id" | "title" | "status" | "dueDate" | "course">[],
  now: Date = new Date(),
  alreadyNotifiedKeys: Set<string> = new Set(),
): DueReminderCandidate[] {
  const results: DueReminderCandidate[] = [];
  const nowMs = now.getTime();

  for (const task of tasks) {
    if (task.status === "DONE" || !task.dueDate) continue;
    const dueMs = new Date(task.dueDate).getTime();
    if (Number.isNaN(dueMs)) continue;

    const diffMs = dueMs - nowMs;
    if (diffMs <= 0) continue;

    const diffHours = diffMs / (1000 * 60 * 60);
    let tier: "H-24" | "H-6" | "H-1" | null = null;
    let urgencyLabel = "";

    if (diffHours <= 1) {
      tier = "H-1";
      const mins = Math.max(1, Math.round(diffMs / 60000));
      urgencyLabel = `Deadline ${mins} menit lagi!`;
    } else if (diffHours <= 6) {
      tier = "H-6";
      urgencyLabel = `Deadline kurang dari ${Math.ceil(diffHours)} jam lagi`;
    } else if (diffHours <= 24) {
      tier = "H-24";
      urgencyLabel = `Deadline H-1 (${Math.round(diffHours)} jam lagi)`;
    }

    if (!tier) continue;
    const key = `${task.id}:${tier}`;
    if (alreadyNotifiedKeys.has(key)) continue;

    const courseTag = task.course ? `[${formatCourseCode(task.course.code, task.course.name)}] ` : "";
    results.push({
      key,
      taskId: task.id,
      tier,
      title: `⏰ ${urgencyLabel}`,
      body: `${courseTag}${task.title}`,
      href: `/dashboard/tasks?taskId=${encodeURIComponent(task.id)}`,
    });
  }

  return results;
}
