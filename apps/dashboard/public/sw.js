const API_CACHE = "ftsd26-api-v1";
const CACHEABLE_PATHS = ["/api/schedule", "/api/schedule/exam", "/api/courses"];

function toSafeInternalHref(rawHref) {
  try {
    const parsed = new URL(String(rawHref || "/dashboard"), self.location.origin);
    if (parsed.origin === self.location.origin && (parsed.protocol === "http:" || parsed.protocol === "https:")) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {}
  return "/dashboard";
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("fatisda-") || (key.startsWith("ftsd26-") && key !== API_CACHE))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_CACHE") {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;

  const isSyncEndpoint =
    url.pathname === "/api/schedule/sync" ||
    url.pathname === "/api/schedule/exam/sync" ||
    url.pathname.startsWith("/api/schedule/sync/") ||
    url.pathname.startsWith("/api/schedule/exam/sync/");

  const isCacheableApi =
    !isSyncEndpoint &&
    CACHEABLE_PATHS.some(
      (prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`)
    );
  if (!isCacheableApi) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const contentType = response.headers.get("content-type") || "";
          const cacheControl = (response.headers.get("cache-control") || "").toLowerCase();
          if (contentType.includes("application/json") && !cacheControl.includes("no-store")) {
            const copy = response.clone();
            caches.open(API_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        return new Response(JSON.stringify({ error: "Offline", cached: false }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      })
  );
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "FTSDUAENAM TaskPanel",
    body: "Ada pembaruan baru di dashboard.",
    href: "/dashboard",
    tag: "ftsd26-notif",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: typeof parsed.title === "string" && parsed.title ? parsed.title : payload.title,
        body: typeof parsed.body === "string" && parsed.body ? parsed.body : payload.body,
        href: toSafeInternalHref(parsed.href),
        tag: typeof parsed.tag === "string" && parsed.tag ? parsed.tag : payload.tag,
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag,
      data: { href: toSafeInternalHref(payload.href) },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const safePath = toSafeInternalHref(event.notification.data?.href);
  const targetUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          if ("navigate" in client && typeof client.navigate === "function") {
            return client.navigate(targetUrl).then((navClient) => (navClient ? navClient.focus() : client.focus()));
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
