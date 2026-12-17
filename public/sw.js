/* PairFit service worker: app-shell caching + push.
 * Plain JS on purpose (no build plugin). Bump VERSION to force an update. */
const VERSION = "v2";
const SHELL_CACHE = `pf-shell-${VERSION}`;
const STATIC_CACHE = `pf-static-${VERSION}`;
const PRECACHE = ["/offline", "/install", "/icons/icon-192.png", "/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => ![SHELL_CACHE, STATIC_CACHE].includes(k)).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Hashed build assets never change: cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  // Pages: network first, then the last cached copy, then the offline page.
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok && res.type === "basic" && !res.redirected) {
            const cache = await caches.open(SHELL_CACHE);
            cache.put(req, res.clone());
          }
          return res;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (
            (await cache.match(req)) ||
            (await cache.match(req, { ignoreSearch: true })) ||
            (await cache.match("/offline")) ||
            Response.error()
          );
        }
      })(),
    );
  }
});

/* ---------- Offline logger ----------
 * The Today page asks us to keep a copy of the logger page and every script it
 * needs, so a workout can be started with no signal. */
self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type !== "warm" || !Array.isArray(msg.urls)) return;
  event.waitUntil(warm(msg.urls.filter((u) => typeof u === "string" && u.startsWith("/"))));
});

async function warm(urls) {
  const shell = await caches.open(SHELL_CACHE);
  const statics = await caches.open(STATIC_CACHE);
  for (const url of urls) {
    try {
      const res = await fetch(url, { credentials: "same-origin" });
      if (!res.ok || res.redirected) continue;
      const html = await res.clone().text();
      await shell.put(url, res);
      const assets = new Set(html.match(/\/_next\/static\/[^"'\s)]+/g) || []);
      await Promise.all(
        [...assets].map(async (a) => {
          if (await statics.match(a)) return;
          const r = await fetch(a);
          if (r.ok) await statics.put(a, r);
        }),
      );
    } catch {
      // Offline or failed: try again next time Today is opened.
    }
  }
}

/* ---------- Push (wired up in milestone 5) ---------- */

self.addEventListener("push", (event) => {
  // iOS can revoke the subscription if a push doesn't show a notification,
  // so always show one, even for an unreadable payload.
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "PairFit";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag,
      data: { url: data.url || "/today" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/today", self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const c of clients) {
        if ("focus" in c) {
          c.navigate(target.href);
          return c.focus();
        }
      }
      return self.clients.openWindow(target.href);
    }),
  );
});
