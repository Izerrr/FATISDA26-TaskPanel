"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { BellOff, BellRing, Loader2, Send, ShieldCheck } from "lucide-react";
import { LiveCalendarFeedCard } from "@/components/schedule/LiveCalendarFeedCard";
import {
  getBrowserNotificationEnabled,
  getBrowserNotificationPermission,
  isBrowserNotificationSupported,
  requestBrowserNotificationPermission,
  setBrowserNotificationEnabled,
  showBrowserNotification,
} from "@/lib/browser-notifications";

interface PushStatusResponse {
  configured: boolean;
  publicKey: string | null;
  subscriptionCount: number;
}

const fetcher = async (url: string): Promise<PushStatusResponse> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Gagal memeriksa status push");
  return res.json();
};

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushAndCalendarSettings() {
  const { data, isLoading, mutate } = useSWR<PushStatusResponse>("/api/push/subscribe", fetcher, {
    revalidateOnFocus: false,
  });

  const [browserSupported, setBrowserSupported] = useState(false);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | "unsupported">("default");
  const [browserEnabled, setBrowserEnabled] = useState(false);
  const [testingNotif, setTestingNotif] = useState(false);

  const [pushSupported, setPushSupported] = useState(false);
  const [browserSub, setBrowserSub] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const notifSupported = isBrowserNotificationSupported();
    setBrowserSupported(notifSupported);
    if (notifSupported) {
      setBrowserPerm(getBrowserNotificationPermission());
      setBrowserEnabled(getBrowserNotificationEnabled());
    }

    const webPushSupported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    setPushSupported(webPushSupported);
    if (webPushSupported) {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setBrowserSub(sub))
        .catch(() => {});
    }
  }, []);

  async function handleEnableBrowserNotifications() {
    setBusy(true);
    setStatusMsg(null);
    try {
      const perm = await requestBrowserNotificationPermission();
      setBrowserPerm(perm);
      if (perm !== "granted") {
        setStatusMsg({
          type: "err",
          text: "Izin notifikasi ditolak browser. Aktifkan izin notifikasi di pengaturan situs browser.",
        });
        return;
      }

      setBrowserEnabled(true);
      await showBrowserNotification(
        {
          title: "Notifikasi TaskPanel Aktif!",
          body: "Kamu akan menerima pengingat tugas baru & deadline langsung di perangkat ini.",
          tag: "ftsduaenam-notif-enabled",
        },
        true,
      );

      // Automatically register VAPID Web Push too if configured on server
      if (pushSupported && data?.configured && data.publicKey) {
        const registration = await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(data.publicKey),
          });
        }
        const json = subscription.toJSON();
        const res = await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: subscription.endpoint,
            keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
          }),
        });
        if (res.ok) {
          setBrowserSub(subscription);
          await mutate();
        }
      }

      setStatusMsg({ type: "ok", text: "Notifikasi browser berhasil diaktifkan untuk perangkat ini." });
    } catch {
      setStatusMsg({ type: "err", text: "Tidak dapat mengaktifkan notifikasi pada browser ini." });
    } finally {
      setBusy(false);
    }
  }

  async function handleDisableBrowserNotifications() {
    setBusy(true);
    setStatusMsg(null);
    try {
      setBrowserNotificationEnabled(false);
      setBrowserEnabled(false);

      if (browserSub) {
        const endpoint = browserSub.endpoint;
        await browserSub.unsubscribe().catch(() => {});
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint }),
        }).catch(() => {});
        setBrowserSub(null);
        await mutate();
      }
      setStatusMsg({ type: "ok", text: "Notifikasi browser dinonaktifkan di perangkat ini." });
    } finally {
      setBusy(false);
    }
  }

  async function handleSendTestNotification() {
    setTestingNotif(true);
    setStatusMsg(null);
    try {
      const sent = await showBrowserNotification(
        {
          title: "🔔 Tes Notifikasi FTSDUAENAM",
          body: "Pengingat tugas baru & deadline siap tampil di perangkat ini!",
          tag: "ftsduaenam-manual-test",
        },
        true,
      );
      setStatusMsg(
        sent
          ? { type: "ok", text: "Notifikasi uji coba dikirim ke perangkat ini." }
          : { type: "err", text: "Browser belum mengizinkan notifikasi." },
      );
    } finally {
      setTestingNotif(false);
    }
  }

  const isActive = browserPerm === "granted" && browserEnabled;

  return (
    <section className="rounded-2xl border border-liquid-border dark:border-slate-800/80 bg-white/90 dark:bg-[#0E1525]/90 p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="text-sm font-bold text-liquid-text dark:text-slate-100">
          Sinkronisasi &amp; Notifikasi
        </h2>
        <p className="mt-0.5 text-xs text-liquid-text-secondary dark:text-slate-400">
          Terima pengingat tugas baru &amp; deadline langsung dari browser (HP maupun Desktop) tanpa harus memasang PWA.
        </p>
      </div>

      {/* Browser Notification Card (works immediately via Notification permission) */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isActive
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {isActive ? <BellRing className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Notifikasi Browser (Tugas Baru &amp; Deadline)
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {!browserSupported
                  ? "Browser atau mode saat ini belum mendukung Notification API."
                  : browserPerm === "denied"
                    ? "Izin notifikasi diblokir. Silakan ubah izin Notifikasi menjadi Izinkan di pengaturan browser."
                    : isActive
                      ? `Aktif di perangkat ini.${browserSub ? ` Web Push latar belakang juga tersambung (${data?.subscriptionCount ?? 1} perangkat).` : ""}`
                      : "Izinkan notifikasi browser agar peringatan tugas baru kelas, undangan kelompok, & deadline H-24/H-6/H-1 muncul otomatis."}
              </p>
            </div>
          </div>

          {browserSupported && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isActive ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleSendTestNotification()}
                    disabled={testingNotif || busy}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" />
                    <span>Tes Notif</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDisableBrowserNotifications()}
                    disabled={busy}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Nonaktifkan</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleEnableBrowserNotifications()}
                  disabled={busy || browserPerm === "denied"}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-liquid-accent px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-liquid-accent-hover disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{browserPerm === "denied" ? "Izin Diblokir" : "Izinkan Notifikasi"}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {!isLoading && data?.configured && browserSub && (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Push latar belakang aktif penuh saat tab ditutup.</span>
          </div>
        )}

        {statusMsg && (
          <p
            className={`mt-2 text-[11px] font-medium ${
              statusMsg.type === "ok"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {statusMsg.text}
          </p>
        )}
      </div>

      {/* Live Calendar Feed */}
      <LiveCalendarFeedCard compact />
    </section>
  );
}
