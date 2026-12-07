"use client";

import { useEffect, useRef } from "react";
import { useNotifications } from "@/hooks/useNotifications";
import { useTasks } from "@/hooks/useTasks";
import {
  DEADLINE_KEYS_KEY,
  NOTIFIED_IDS_KEY,
  collectDueSoonReminders,
  getBrowserNotificationEnabled,
  getBrowserNotificationPermission,
  loadStoredKeySet,
  saveStoredKeyList,
  showBrowserNotification,
} from "@/lib/browser-notifications";

export function useBrowserNotifications(enabledUser: boolean, guildId: string | null) {
  const { notifications } = useNotifications(enabledUser);
  const { tasks } = useTasks(enabledUser ? guildId : null);
  const seededRef = useRef(false);

  // 1. Trigger native browser notification when a brand-new in-app notification arrives
  useEffect(() => {
    if (!enabledUser || notifications.length === 0) return;

    const seen = loadStoredKeySet(NOTIFIED_IDS_KEY);
    const seenSet = new Set(seen);

    // On first initialization (when storage has no history yet), seed existing notifications silently
    if (!seededRef.current && seen.length === 0) {
      seededRef.current = true;
      saveStoredKeyList(
        NOTIFIED_IDS_KEY,
        notifications.map((n) => n.id),
      );
      return;
    }
    seededRef.current = true;

    const freshUnread = notifications.filter((n) => !n.isRead && !seenSet.has(n.id));
    if (freshUnread.length === 0) return;

    const updatedIds = [...seen, ...freshUnread.map((n) => n.id)];
    saveStoredKeyList(NOTIFIED_IDS_KEY, updatedIds);

    if (getBrowserNotificationPermission() !== "granted" || !getBrowserNotificationEnabled()) {
      return;
    }

    for (const notif of freshUnread.slice(0, 3)) {
      void showBrowserNotification({
        title: notif.title,
        body: notif.body,
        tag: `notif-${notif.id}`,
        href: notif.href || "/dashboard",
      });
    }
  }, [enabledUser, notifications]);

  // 2. Periodically scan active tasks for approaching deadlines (H-24, H-6, H-1)
  useEffect(() => {
    if (!enabledUser || tasks.length === 0) return;

    function runDeadlineScan() {
      if (getBrowserNotificationPermission() !== "granted" || !getBrowserNotificationEnabled()) {
        return;
      }

      const sentList = loadStoredKeySet(DEADLINE_KEYS_KEY);
      const sentSet = new Set(sentList);
      const candidates = collectDueSoonReminders(tasks, new Date(), sentSet);
      if (candidates.length === 0) return;

      const nextList = [...sentList, ...candidates.map((c) => c.key)];
      saveStoredKeyList(DEADLINE_KEYS_KEY, nextList);

      for (const item of candidates.slice(0, 2)) {
        void showBrowserNotification({
          title: item.title,
          body: item.body,
          tag: `deadline-${item.key}`,
          href: item.href,
        });
      }
    }

    runDeadlineScan();
    const timer = setInterval(runDeadlineScan, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [enabledUser, tasks]);
}
