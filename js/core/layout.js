import { renderFooter } from "../../components/footer.js?v=202701010436";
import { hydrateNavbar, renderNavbar } from "../../components/navbar.js?v=202701010436";
import { initGlobalAudioDock } from "../../components/liveAudioDock.js?v=202701010436";
import { hydrateTabs } from "../../components/tabs.js?v=202701010436";
import { initPageAnimations } from "./animations.js?v=202701010436";

// Shared page shell: navigation, footer, audio dock, animations and PWA registration.
// Every page controller in js/pages/ calls setupLayout("<its page>.html") first.

function registerPWA() {
  if (!document.querySelector('link[rel="manifest"]')) {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "./manifest.json";
    document.head.appendChild(link);
  }
  if (!document.querySelector('link[rel="apple-touch-icon"]')) {
    const appleIcon = document.createElement("link");
    appleIcon.rel = "apple-touch-icon";
    appleIcon.href = "./Logos/lsl-logo.png";
    document.head.appendChild(appleIcon);
  }
  if ("serviceWorker" in navigator) {
    let refreshing = false;
    const hadWorker = Boolean(navigator.serviceWorker.controller);

    // Apply a newly published worker automatically so users do not need a hard refresh.
    // On a first visit there is nothing old to replace, so the page is left alone.
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing || !hadWorker) return;
      refreshing = true;
      window.location.reload();
    });

    window.addEventListener("load", async () => {
      try {
        const registration = await navigator.serviceWorker.register("./service-worker.js?v=20261226-final2", {
          updateViaCache: "none",
        });
        await registration.update();
      } catch (error) {
        console.error("Service worker registration failed", error);
      }
    }, { once: true });
  }
}

function mediaFallbackMessage(element, message) {
  const frame = element.closest(".media-frame, .imt-media-card, .media-card");
  if (!frame || frame.querySelector(".media-load-fallback")) return;

  element.classList.add("media-load-failed");
  const fallback = document.createElement("span");
  fallback.className = "media-load-fallback";
  fallback.setAttribute("role", "status");
  fallback.textContent = message;
  frame.appendChild(fallback);
}

function hydrateMediaRecovery() {
  if (document.documentElement.dataset.mediaRecoveryReady) return;
  document.documentElement.dataset.mediaRecoveryReady = "true";

  document.addEventListener(
    "error",
    (event) => {
      const media = event.target;
      if (!(media instanceof HTMLImageElement) && !(media instanceof HTMLVideoElement)) return;
      mediaFallbackMessage(media, media instanceof HTMLVideoElement ? "This video could not be played." : "This photo could not be loaded.");
    },
    true
  );

  document.addEventListener(
    "loadedmetadata",
    (event) => {
      const video = event.target;
      if (!(video instanceof HTMLVideoElement)) return;
      video.closest(".media-frame, .imt-media-card, .media-card")?.classList.add("media-is-ready");
    },
    true
  );
}

export function setupLayout(activeHref) {
  document.getElementById("site-navbar").innerHTML = renderNavbar(activeHref);
  document.getElementById("site-footer").innerHTML = renderFooter();
  initGlobalAudioDock();
  hydrateNavbar();
  hydrateTabs();
  hydrateMediaRecovery();
  initPageAnimations();
  registerPWA();
}
