const CACHE_VERSION = "20261224w";
// Cache storage is shared by every path on the host. A beta activation must
// leave the original /52/ installation (and its offline game) alone.
const BETA = new URL(self.registration.scope).pathname.endsWith("/52/beta/");
const CACHE_PREFIX = BETA ? "pips-52-beta-" : "byronic-52-";
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const GAME_ASSET_VERSION = "20261224w";

// Playing cards, item badges and the drawn backs all live in the Pips scripts.
// Match the exact request used for the play fragment, even on a cold offline deal.
const withVersion = file => `./${file}?v=${GAME_ASSET_VERSION}`;
const APP_SHELL = [
  "./", "./index.html", "./game.html", withVersion("game.html"),
  "./repair.html", "./daily.html", "./settings.html", "./profile.html", "./heroes.html", "./shop.html",
  "./manifest.webmanifest", "./images/fonts/fredoka.woff2",
  "./images/card_backs/oll_logo.png", "./images/card_backs/muse_logo.png",
  "./images/card_backs/Maraoke.png", "./images/card_backs/rocco_birthday.png",
  ...["icon.svg", "favicon.ico", "images/icons/favicon-16.png", "images/icons/favicon-32.png",
    "images/icons/app.svg", "images/icons/apple-touch-icon.png", "images/icons/icon-192.png",
    "images/icons/icon-512.png", "images/icons/icon-maskable-512.png"].map(withVersion),
  ...["app-shell", "styles", "daily", "settings", "profile", "heroes", "shop"].map(name => withVersion(name + ".css")),
  ...[
    "load-recovery", "constants", "app-strings", "text-catalog-overrides", "text-catalog", "app-shell", "storage",
    "item-stats", "cosmetics", "card-back-catalog-overrides", "state", "powers", "cheats",
    "cheat-balance-overrides", "apply-cheat-balance-overrides", "logic", "render", "input", "main",
    "fullscreen", "daily", "daily-page", "settings", "profile-page", "collection", "heroes", "leaderboard",
    "pwa-update", "pips", "pips-backs", "pips-items", "pips-fx", "pips-feedback",
  ].map(name => withVersion("js/" + name + ".js")),
];

// Editors are not shipped by every launcher. A missing editor must never
// prevent the player from installing or starting the game offline.
const EDITORS = BETA ? [] : ["shop-index","text-index","cheat-index"].flatMap(name => [
  "./" + name + ".html", withVersion(name + ".css"), withVersion("js/" + name + ".js"),
]);

// The host sends Vary: User-Agent, Accept-Encoding. Requests made by addAll
// and by the page may differ on those headers, even on the same phone.
// Only the public game files below have identical content for every player.
const STATIC_URLS = new Set([...APP_SHELL, ...EDITORS].map(file =>
  new URL(file, self.registration.scope).href));
const STATIC_PATHS = new Map([...STATIC_URLS].map(url => [new URL(url).pathname, url]));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(async cache => {
    const reload = path => new Request(path, { cache: "reload" });
    // A missing optional drawing or editor must not block a corrective update.
    const optional = path => /\.(?:png|svg|ico)(?:\?|$)/.test(path);
    await cache.addAll(APP_SHELL.filter(file => !optional(file)).map(reload));
    await Promise.allSettled([...APP_SHELL.filter(optional), ...EDITORS].map(path => cache.add(reload(path))));
  }));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((cacheName) => cacheName.startsWith(CACHE_PREFIX) && cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || !url.href.startsWith(self.registration.scope)) return;
  if (!BETA && url.pathname.startsWith("/52/beta/")) return;
  if (url.pathname.endsWith("/repair.html") && url.searchParams.has("connection-check")) {
    event.respondWith(fetch(request, { cache: "no-store" }).catch(() => new Response("", { status:503 })));
    return;
  }

  const navigate = request.mode === "navigate";
  const current = STATIC_PATHS.get(url.pathname);
  if (!current && !navigate) return;
  const code = /\.(?:html?|js|css|json|csv|webmanifest)$/.test(url.pathname);
  const refresh = navigate || code || request.cache === "reload" || request.cache === "no-store";
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Store only known player files, never a separate copy for each run URL.
    const key = STATIC_URLS.has(url.href) ? url.href : current;
    const cached = async () => {
      if (key) {
        const hit = await cache.match(key, { ignoreVary:true });
        if (hit) return hit;
      }
      if (navigate) return cache.match("./index.html", { ignoreVary:true });
    };
    if (!refresh) {
      const hit = await cached();
      if (hit) return hit;
    }
    let response;
    try {
      response = await fetch(request, refresh ? {cache:"no-store"} : {});
    } catch {
      return (await cached()) || Response.error();
    }
    if (!response.ok) return (await cached()) || response;
    if (key && response.type === "basic" && (navigate || STATIC_URLS.has(url.href))) {
      event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
    }
    return response;
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING" && event.data?.confirmed) {
    self.skipWaiting();
  }
});
