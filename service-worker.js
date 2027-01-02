/* =========================================================
   LSL SERVICE WORKER
   Lantern Soccer League
   =========================================================

   Strategy
   ---------------------------------------------------------
   1. HTML / page navigation
      -> NETWORK FIRST
      -> Cache fallback only when offline

   2. LSL Pulse
      -> NETWORK FIRST
      -> Never allow an old Pulse version to silently win

   3. JSON / data
      -> NETWORK FIRST
      -> Cache fallback when offline

   4. CSS / JS / images / fonts
      -> STALE WHILE REVALIDATE
      -> Fast loading while still updating in background

   5. Firebase / external services
      -> NEVER intercepted if cross-origin

   6. Old service-worker caches
      -> Automatically deleted on activation
   ========================================================= */

const CACHE_NAME = "lsl-cache-v252";
const NETWORK_TIMEOUT_MS = 6_000;

/*
 * Static files that are safe to cache.
 *
 * IMPORTANT:
 * Do not put Firebase-generated/user-specific data here.
 */
const APP_SHELL = [
  "./",
  "./index.html",
  "./season-recap.html",
  "./all-time.html",
  "./tournament.html",
  "./hall-of-fame.html",
  "./free-agents.html",
  "./records.html",
  "./record-watch.html",
  "./captaincy.html",
  "./lsl-timeline.html",
  "./player-vs-player.html",
  "./player-tiers.html",
  "./projected.html",
  "./player.html",
  "./player-card-studio.html",
  "./team.html",
  "./unites.html",
  "./live-match-centre.html",
  "./season-comparison.html",
  "./calendar.html",
  "./my-lsl.html",
  "./signup.html",
  "./matches.html",
  "./standings.html",
  "./news.html",
  "./live-audio.html",
  "./manifest.json",
  "./data/shared/partners.json",
  "./data/shared/rules.json",
  "./data/shared/news.json",

  /* Main CSS */
  "./css/base/main.css?v=202701020241",
  "./css/base/components.css?v=202701020241",
  "./css/base/responsive.css?v=202701020241",
  "./css/base/modern-system.css?v=202701020241",
  "./css/base/brand-colors.css?v=202701020241",
  "./css/base/site-redesign.css?v=202701020241",
  "./css/base/lsl-motion.css?v=202701020241",
  "./css/pages/all-time.css?v=202701020241",
  "./css/pages/projected.css?v=202701020241",
  "./css/pages/homepage.css?v=202701020241",
  "./css/pages/imt-microsite.css?v=202701020241",
  "./css/pages/playoff-bracket.css?v=202701020241",
  "./components/bracketTree.js?v=202701020241",
  "./css/pages/players.css?v=202701020241",
  "./css/pages/player-profile.css?v=202701020241",
  "./css/pages/match-card.css?v=202701020241",
  "./css/pages/media-frame.css?v=202701020241",
  "./css/pages/matches.css?v=202701020241",
  "./css/pages/transactions.css?v=202701020241",
  "./css/pages/signup.css?v=202701020241",
  "./css/pages/rules.css?v=202701020241",
  "./css/pages/news.css?v=202701020241",
  "./css/pages/player-card-studio.css?v=202701020241",
  "./css/pages/team-starting-seven.css?v=202701020241",
  "./css/pages/unites.css?v=202701020241",
  "./css/pages/live-match-centre.css?v=202701020241",
  "./css/pages/live-audio.css?v=202701020241",
  "./css/pages/player-tiers.css?v=202701020241",
  "./css/pages/home-facts.css?v=202701020241",
  "./css/pages/records.css?v=202701020241",
  "./css/pages/hall-of-fame.css?v=202701020241",
  "./css/pages/free-agents.css?v=202701020241",
  "./css/pages/archive-pages.css?v=202701020241",
  "./css/pages/game-enhancements.css?v=202701020241",
  "./css/pages/feature-tools.css?v=202701020241",

  /* Core JS */
  "./js/pages/home.js?v=202701020241",
  "./js/pages/signup.js?v=202701020241",
  "./js/pages/rules.js?v=202701020241",
  "./js/pages/matches.js?v=202701020241",
  "./js/pages/standings.js?v=202701020241",
  "./js/pages/news.js?v=202701020241",
  "./js/pages/seasonRecap.js?v=202701020241",
  "./js/pages/teams.js?v=202701020241",
  "./js/pages/allTime.js?v=202701020241",
  "./js/features/statBook.js?v=202701020241",
  "./js/pages/records.js?v=202701020241",
  "./js/core/teamNames.js?v=202701020241",
  "./components/teamCard.js?v=202701020241",
  "./components/ratingGuide.js?v=202701020241",
  "./js/models/overallRating.js?v=202701020241",
  "./components/matchCard.js?v=202701020241",
  "./components/mediaFrame.js?v=202701020241",
  "./components/formStrip.js?v=202701020241",
  "./js/pages/tournament.js?v=202701020241",
  "./js/models/tournamentData.js?v=202701020241",
  "./js/models/playerHistory.js?v=202701020241",
  "./js/models/scoutingReports.js?v=202701020241",
  "./js/core/config.js?v=202701020241",
  "./js/core/dataLoader.js?v=202701020241",
  "./js/core/utils.js?v=202701020241",
  "./js/core/layout.js?v=202701020241",
  "./js/core/leagueEngine.js?v=202701020241",
  "./js/pages/playerVsPlayer.js?v=202701020241",
  "./js/pages/playerTiers.js?v=202701020241",
  "./js/pages/playerProfile.js?v=202701020241",
  "./js/pages/playerCardStudio.js?v=202701020241",
  "./js/pages/teamProfile.js?v=202701020241",
  "./js/pages/game.js?v=202701020241",
  "./components/matchLineupRatings.js?v=202701020241",
  "./js/features/teamStartingSeven.js?v=202701020241",
  "./js/pages/unites.js?v=202701020241",
  "./js/pages/liveMatchCentre.js?v=202701020241",
  "./js/models/liveMatchCentreModel.js?v=202701020241",
  "./js/pulse/liveMatchCentreSync.js?v=202701020241",
  "./js/pages/projected.js?v=202701020241",
  "./js/models/playerProjectionModel.js?v=202701020241",
  "./js/core/animations.js?v=202701020241",
  "./js/pages/hallOfFame.js?v=202701020241",
  "./js/pages/freeAgents.js?v=202701020241",
  "./js/pages/recordWatch.js?v=202701020241",
  "./js/pages/captaincy.js?v=202701020241",
  "./js/pages/lslTimeline.js?v=202701020241",
  "./js/features/calendarLinks.js?v=202701020241",
  "./js/features/combineCountdown.js?v=202701020241",
  "./js/core/seasonDates.js?v=202701020241",
  "./js/features/userCollections.js?v=202701020241",
  "./js/models/seasonComparisonModel.js?v=202701020241",
  "./js/features/matchSummaryImage.js?v=202701020241",
  "./js/pages/myLsl.js?v=202701020241",
  "./js/pages/seasonComparison.js?v=202701020241",
  "./js/pages/calendar.js?v=202701020241",

  "./js/models/coachRatings.js?v=202701020241",
  "./js/models/matchRecordModel.js?v=202701020241",
  "./js/features/shareLinks.js?v=202701020241",
  "./js/pulse/leagueAdmin.js?v=202701020241",
  "./js/pulse/pulseAccounts.js?v=202701020241",
  "./js/pulse/firebaseClient.js?v=202701020241",
  "./js/pulse/firebaseConfig.js?v=202701020241",
  "./components/playoffBracket.js?v=202701020241",
  "./components/standingsTable.js?v=202701020241",

  /* Components */
  "./components/navbar.js?v=202701020241",
  "./js/core/themeBootstrap.js?v=202701020241",
  "./js/core/theme.js?v=202701020241",
  "./components/liveAudioDock.js?v=202701020241",
  "./components/footer.js?v=202701020241",
  "./components/tabs.js?v=202701020241",
  "./components/dialog.js?v=202701020241",
  "./js/pages/liveAudioPage.js?v=202701020241",
  "./js/features/homeSpotlights.js?v=202701020241",
  "./js/models/onThisWeek.js?v=202701020241",

  /* Logo */
  "./Logos/lsl-mark.webp",
  "./Logos/icons/icon-32.png",
  "./Logos/icons/icon-192.png",
  "./Logos/lantern-of-knowledge-academy.png",
  "./Logos/NoInternet.png",
];

/*
 * These pages are important to LSL Pulse.
 *
 * They are NOT precached.
 * They are fetched from the network first.
 */
const PULSE_PATHS = [
  "/lsl-pulse.html",
  "/pulse-user.html",
  "/js/pulse/lslPulse.js",
  "/js/pulse/pulseUser.js",
  "/js/pulse/firebaseClient.js",
  "/js/pulse/pulseAccounts.js",
  "/js/pulse/pulseFirebase.js",
  "/js/pulse/pulseNotifications.js",
  "/js/pulse/pulseShared.js",
];

/*
 * Requests that should never be cached.
 *
 * This prevents the service worker from interfering with
 * authentication, Firebase/API-style requests, or other
 * dynamic resources.
 */
const NEVER_CACHE_PATHS = [
  "/api/",
  "/auth/",
  "/firestore/",
  "/firebase/",
];

/* =========================================================
   HELPERS
   ========================================================= */

function isSameOrigin(url) {
  return url.origin === self.location.origin;
}

function isPulseRequest(url) {
  const pathname = url.pathname;

  return PULSE_PATHS.some((path) => {
    return pathname.endsWith(path);
  });
}

function isNetworkFirstAsset(url) {
  return /\.(?:js|css)$/i.test(url.pathname);
}

function isDataRequest(url) {
  return (
    url.pathname.includes("/data/") ||
    url.pathname.endsWith(".json")
  );
}

function isMediaRequest(url) {
  return url.pathname.includes("/media/");
}

function shouldNeverCache(url) {
  return NEVER_CACHE_PATHS.some((path) =>
    url.pathname.includes(path)
  );
}

function isStaticAsset(request) {
  const destination = request.destination;

  return [
    "script",
    "style",
    "image",
    "font",
    "audio",
    "video",
  ].includes(destination);
}

/*
 * Only cache complete, successful responses. A 206 is part of a file, which
 * the cache refuses to store.
 */
function isCacheableResponse(response) {
  return (
    response &&
    response.status === 200 &&
    response.type !== "opaque"
  );
}

async function fetchWithTimeout(request, timeoutMs = NETWORK_TIMEOUT_MS) {
  if (typeof AbortController !== "function") return fetch(request);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

/* =========================================================
   INSTALL
   ========================================================= */

self.addEventListener("install", (event) => {
  console.log("[LSL SW] Installing:", CACHE_NAME);

  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        /*
         * Cache files individually instead of using cache.addAll().
         *
         * This is more reliable because one missing file will not
         * cause the entire service worker installation to fail.
         */
        for (const file of APP_SHELL) {
          try {
            await cache.add(file);
            console.log("[LSL SW] Cached:", file);
          } catch (error) {
            console.warn(
              "[LSL SW] Could not cache:",
              file,
              error
            );
          }
        }
      })
      .then(() => self.skipWaiting())
  );
});

/* =========================================================
   ACTIVATE
   ========================================================= */

self.addEventListener("activate", (event) => {
  console.log("[LSL SW] Activating:", CACHE_NAME);

  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => {
              console.log(
                "[LSL SW] Deleting old cache:",
                name
              );

              return caches.delete(name);
            })
        );
      })
      .then(() => self.clients.claim())
  );
});

/* =========================================================
   FETCH
   ========================================================= */

self.addEventListener("fetch", (event) => {
  const request = event.request;

  /*
   * Only GET requests are handled.
   */
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  /*
   * Never touch external requests.
   *
   * This is especially important for Firebase, Google APIs,
   * CDNs, analytics, etc.
   */
  if (!isSameOrigin(url)) {
    return;
  }

  /*
   * Never cache explicitly dynamic paths.
   */
  if (shouldNeverCache(url)) {
    return;
  }

  /*
   * Video and audio go straight to the network. The browser asks for them in
   * pieces so they start at once; answering from here would download the whole
   * file first, stop iPhones from playing it, and fill the phone's storage.
   */
  if (request.headers.has("range") || ["video", "audio"].includes(request.destination)) {
    return;
  }

  /* =======================================================
     1. LSL PULSE
     =======================================================

     Pulse is dynamic and should always try the network first.

     This prevents an old service worker from returning an
     outdated Pulse page or outdated Pulse JavaScript.
  */
  if (isPulseRequest(url)) {
    event.respondWith(networkFirst(request));
    return;
  }

  /* =======================================================
     2. PAGE NAVIGATION
     =======================================================

     HTML pages should always prefer the live website.
  */
  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  /* =======================================================
     3. DATA / JSON
     =======================================================

     Scores, standings, player data, etc. should prefer the
     newest available data.
  */
  if (isDataRequest(url)) {
    event.respondWith(networkFirst(request));
    return;
  }

  /*
   * Uploaded media is versioned by filename. Prefer the network so a newly
   * published clip or replacement image never gets stuck behind an old cache.
   */
  if (isMediaRequest(url)) {
    event.respondWith(networkFirst(request, { cache: "no-store" }));
    return;
  }

  /* =======================================================
     4. LIVE SITE CODE
     =======================================================

     Site JavaScript and CSS should not wait for a background
     stale-while-revalidate update before showing a new fix.
  */
  if (isNetworkFirstAsset(url)) {
    event.respondWith(networkFirst(request, { cache: "no-store" }));
    return;
  }

  /* =======================================================
     5. STATIC ASSETS
     =======================================================

     CSS, normal JS, images, fonts, etc.

     Serve cache immediately, then update the cache.
  */
  if (isStaticAsset(request)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  /*
   * Everything else gets network first.
   */
  event.respondWith(networkFirst(request));
});

/* =========================================================
   WEB PUSH
   ========================================================= */

// Links arrive relative to the site ("./news.html?id=..."). Resolving them against
// this worker's scope keeps them under /LSL/, and anything that points to another
// website falls back to Pulse.
function siteUrl(path) {
  const fallback = new URL("./lsl-pulse.html", self.registration.scope);
  try {
    const url = new URL(path || fallback, self.registration.scope);
    return url.href.startsWith(self.registration.scope) ? url.href : fallback.href;
  } catch {
    return fallback.href;
  }
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() || {};
  } catch {
    payload = { data: { body: event.data.text() } };
  }

  const message = { ...payload.notification, ...payload.data };
  const icon = siteUrl("./Logos/icons/icon-192.png");

  event.waitUntil(
    self.registration.showNotification(message.title || "LSL Update", {
      body: message.body || "",
      icon,
      badge: siteUrl("./Logos/icons/alert-badge.png"),
      data: { url: siteUrl(message.url) },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = siteUrl(event.notification.data?.url);

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = windows.find((client) => client.url.startsWith(self.registration.scope));
    if (!open) return self.clients.openWindow(targetUrl);
    try {
      await open.navigate(targetUrl);
      return await open.focus();
    } catch {
      return self.clients.openWindow(targetUrl);
    }
  })());
});

/* =========================================================
   NETWORK FIRST
   ========================================================= */

async function networkFirst(request, fetchOptions = {}) {
  const networkRequest = Object.keys(fetchOptions).length
    ? new Request(request, fetchOptions)
    : request;

  try {
    const response = await fetchWithTimeout(networkRequest);

    /*
     * Never replace a good cached file with an error response.
     */
    if (isCacheableResponse(response)) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }

    return response;
  } catch (error) {
    console.warn(
      "[LSL SW] Network failed:",
      request.url
    );

    const cached = await caches.match(request);

    if (cached) {
      return cached;
    }

    return new Response("This LSL resource is unavailable offline.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=UTF-8" },
    });
  }
}

function offlinePageResponse() {
  const logoURL = new URL("./Logos/NoInternet.png", self.registration.scope).href;
  return new Response(
    `<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="theme-color" content="#171a18">
        <title>LSL Offline</title>
        <style>
          :root { color-scheme: dark; font-family: Inter, "Segoe UI", system-ui, sans-serif; background: #171a18; color: #f2f3ef; }
          * { box-sizing: border-box; }
          body { min-height: 100vh; margin: 0; padding: 36px 20px; display: grid; place-items: center; background: #171a18; }
          main { width: min(100%, 760px); text-align: center; }
          .status { display: inline-flex; align-items: center; gap: 9px; color: #e7bd70; font-size: .78rem; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
          .status::before { width: 9px; height: 9px; border-radius: 50%; background: #e7bd70; content: ""; box-shadow: 0 0 0 4px rgb(231 189 112 / 14%); }
          h1 { margin: 12px 0 8px; font-size: clamp(1.8rem, 5vw, 2.6rem); line-height: 1.1; }
          .intro { max-width: 560px; margin: 0 auto 22px; color: #bbc7be; line-height: 1.65; }
          .details { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; margin: 0 0 22px; text-align: left; }
          .detail { min-width: 0; padding: 12px 14px; border: 1px solid #39443d; border-radius: 8px; background: #1b231e; }
          .detail dt { margin-bottom: 5px; color: #aab7ad; font-size: .68rem; font-weight: 750; text-transform: uppercase; }
          .detail dd { margin: 0; overflow-wrap: anywhere; font-size: .92rem; font-weight: 700; font-variant-numeric: tabular-nums; }
          time { color: #f4d394; font-size: 1.05rem !important; }
          .logo { display: block; width: min(250px, 62vw); max-height: 250px; margin: 0 auto 22px; object-fit: contain; }
          .copy-title { margin: 0 0 8px; color: #f4d394; font-size: 1.25rem; }
          .copy { max-width: 590px; margin: 0 auto; color: #c0cbc3; line-height: 1.65; }
          .reasons { width: fit-content; max-width: 100%; margin: 12px auto 20px; padding-left: 22px; color: #c0cbc3; text-align: left; line-height: 1.7; }
          button { min-height: 44px; padding: 10px 18px; border: 1px solid #57936a; border-radius: 7px; background: #124b29; color: white; font: inherit; font-weight: 800; cursor: pointer; }
          button:hover { background: #176137; }
          button:focus-visible { outline: 3px solid #f4d394; outline-offset: 3px; }
          @media (max-width: 560px) { body { padding: 25px 16px; } .details { grid-template-columns: repeat(2, minmax(0, 1fr)); } .detail { padding: 10px; } }
          @media (prefers-reduced-motion: no-preference) { main { animation: arrive .5s ease-out both; } @keyframes arrive { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } } }
        </style>
      </head>
      <body>
        <main>
          <div class="status">Connection unavailable</div>
          <h1>No Internet Connection</h1>
          <p class="intro">The live LSL site is not responding. These diagnostics come from this device and work offline.</p>
          <dl class="details" aria-label="Offline diagnostics">
            <div class="detail"><dt>Local time (IRL)</dt><dd><time id="local-time"></time></dd></div>
            <div class="detail"><dt>Local date</dt><dd id="local-date"></dd></div>
            <div class="detail"><dt>Time zone (EST/EDT when applicable)</dt><dd id="timezone"></dd></div>
            <div class="detail"><dt>UTC offset</dt><dd id="utc-offset"></dd></div>
            <div class="detail"><dt>Region estimate (device time zone)</dt><dd id="location"></dd></div>
            <div class="detail"><dt>Public IP</dt><dd>Not available offline</dd></div>
            <div class="detail"><dt>Browser language</dt><dd id="locale"></dd></div>
            <div class="detail"><dt>Network signal</dt><dd id="network-signal"></dd></div>
            <div class="detail"><dt>Connection type</dt><dd id="connection-type"></dd></div>
            <div class="detail"><dt>Site status</dt><dd>Could not connect</dd></div>
          </dl>
          <img class="logo" src="${logoURL}" alt="No Internet connection">
          <h2 class="copy-title">Lantern Soccer League is Offline.</h2>
          <p class="copy">The Lantern Soccer League could not connect to the live website. Check your internet connection and try again. Problem might be:</p>
          <ul class="reasons">
            <li>Your internet connection is disconnected or unstable.</li>
            <li>The LSL website or its hosting service is temporarily unavailable.</li>
            <li>A network, firewall, or DNS setting is blocking the connection.</li>
          </ul>
          <button type="button" onclick="location.reload()">Try again</button>
        </main>
        <script>
          const locale = navigator.language || "en-CA";
          const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Device local time";
          const timeFormatter = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", second: "2-digit", timeZoneName: "short" });
          const dateFormatter = new Intl.DateTimeFormat(locale, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
          const offsetLabel = (date) => { const minutes = -date.getTimezoneOffset(); const sign = minutes >= 0 ? "+" : "-"; const absolute = Math.abs(minutes); return "UTC" + sign + String(Math.floor(absolute / 60)).padStart(2, "0") + ":" + String(absolute % 60).padStart(2, "0"); };
          const updateClock = () => { const now = new Date(); const region = zone.split("/").pop().replace(/_/g, " "); document.getElementById("local-time").dateTime = now.toISOString(); document.getElementById("local-time").textContent = timeFormatter.format(now); document.getElementById("local-date").textContent = dateFormatter.format(now); document.getElementById("timezone").textContent = zone; document.getElementById("utc-offset").textContent = offsetLabel(now); document.getElementById("location").textContent = region + " (" + zone + ")"; document.getElementById("locale").textContent = locale; document.getElementById("network-signal").textContent = navigator.onLine ? "Network detected; site unreachable" : "Offline"; document.getElementById("connection-type").textContent = navigator.connection && navigator.connection.effectiveType ? navigator.connection.effectiveType : "Not reported by browser"; };
          updateClock(); setInterval(updateClock, 1000);
        </script>
      </body>
    </html>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "no-store" } }
  );
}

/* =========================================================
   NAVIGATION NETWORK FIRST
   ========================================================= */

async function networkFirstNavigation(request) {
  try {
    const response = await fetchWithTimeout(request);

    if (isCacheableResponse(response)) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }

    return response;
  } catch (error) {
    console.warn(
      "[LSL SW] Navigation network failed:",
      request.url
    );

    /*
     * First the exact page, then the same page saved with another link, such as
     * a different player. The page reads its own address, so it shows the right one.
     */
    const cachedPage = (await caches.match(request)) || (await caches.match(request, { ignoreSearch: true }));

    if (cachedPage) {
      return cachedPage;
    }

    return offlinePageResponse();
  }
}

/* =========================================================
   STALE WHILE REVALIDATE
   ========================================================= */

async function staleWhileRevalidate(request) {
  const cached = await caches.match(request);

  const networkUpdate = fetch(request)
    .then(async (response) => {
      if (isCacheableResponse(response)) {
        const cache = await caches.open(CACHE_NAME);

        await cache.put(
          request,
          response.clone()
        );
      }

      return response;
    })
    .catch((error) => {
      console.warn(
        "[LSL SW] Background update failed:",
        request.url
      );

      return null;
    });

  /*
   * If cached, return it immediately.
   *
   * The network request continues in the background.
   */
  if (cached) {
    return cached;
  }

  /*
   * Nothing cached yet, so wait for network.
   */
  const response = await networkUpdate;

  if (response) {
    return response;
  }

  return new Response(
    "Resource unavailable.",
    {
      status: 503,
      headers: {
        "Content-Type": "text/plain",
      },
    }
  );
}

/* =========================================================
   MESSAGE HANDLING
   ========================================================= */

self.addEventListener("message", (event) => {
  if (!event.data) {
    return;
  }

  /*
   * Allows the website to force the service worker to activate.
   */
  if (event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }

  /*
   * Allows the website to completely clear the LSL cache.
   */
  if (event.data.type === "CLEAR_LSL_CACHE") {
    event.waitUntil(
      caches.delete(CACHE_NAME).then(() => {
        console.log("[LSL SW] Cache cleared.");
      })
    );
  }
});

