import { isOptionalCollectibleSoundLoadError } from "./lib/optionalCollectibleSoundError";
import { isKidsRouteActive } from "./kids/routePrivacy";
// ============================================
// src/main.tsx — Entrée principale Cloudflare + React + Tailwind
// ✅ NEW: SAFE MODE anti "Aïe aïe aïe" (SW/caches)
// ✅ NEW: ONE-SHOT PURGE (même sans crash) pour virer SW/caches foireux
// ✅ FIX: ne plus purger automatiquement (freeze Stackblitz "Open in new tab")
// ✅ FIX: purge=1 NE BOUCLE PLUS (retire ?purge=1 avant reload)
// ✅ NEW: AsyncGuard + BootGuard + MemoryWatchdog
// ============================================
import React from "react";
import { initGoogleConsentPreview } from "./monetization/googleConsentPreview";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./styles/responsive-landscape.css";
import ErrorBoundary from "./components/ErrorBoundary";
import AsyncGuard from "./components/AsyncGuard";
import BootGuard from "./components/BootGuard";
import { startMemoryWatchdog } from "./utils/memoryWatchdog";
import { installPlayerNameTypography } from "./lib/playerNameTypography";
import { getRuntimePlatform, isCapacitorNativeRuntime } from "./lib/nativePlatform";
import { ensureNativeAdMobReady } from "./monetization/nativeAdMob";
import { isConstrainedRuntimeDevice, isGameplayRuntime, isRuntimeHidden, scheduleRuntimeIdle } from "./lib/runtimePerformance";
import { initNativeSocialAuthBridge } from "./lib/socialAuth";
import { initNativePersonalCloudBridge } from "./lib/personalCloudApi";
import { initGlobalSyncOrchestrator } from "./lib/sync/syncOrchestrator";
import { shouldAttemptRemoteWork } from "./lib/offlineFirstRuntime";
import { initKeepAwakeRuntime } from "./lib/keepAwake";
import { installResponsiveLayout } from "./lib/responsiveLayout";
import { recordReactFreezeCommit, startFreezeWatchIfEnabled } from "./lib/freezeWatch";

function markBootPhase(phase: string) {
  try { performance.mark(`mss:boot:${phase}`); } catch {}
}

markBootPhase("entry");
initGoogleConsentPreview();

// Publie la plateforme avant le premier rendu afin que les garde-fous CSS
// Android soient actifs dès la première frame.
try {
  document.documentElement.dataset.mscRuntimePlatform = getRuntimePlatform();
} catch {}

// Responsive global: une seule source de vérité pour portrait/paysage,
// téléphone/tablette/TV. Les pages existantes héritent des règles CSS sans
// câblage route par route.
installResponsiveLayout();

// Si le Freeze Watchdog a été activé lors d'une session précédente, il doit
// démarrer AVANT les timers/sync globaux afin de pouvoir identifier leur callback
// exact s'ils figent le WebView plus tard.
startFreezeWatchIfEnabled();

// ✅ démarre le watchdog mémoire Android/WebView
startMemoryWatchdog();

// Écran actif par défaut : natif Android + Screen Wake Lock web/PWA.
initKeepAwakeRuntime();

// OFFLINE-FIRST W6 : coordinateur unique de toutes les files de synchronisation.
// Le gameplay ne l'attend jamais ; il reprend automatiquement au reconnect.
initGlobalSyncOrchestrator();

// Android : AdMob/UMP ne fait plus partie du critical path du boot/auth.
// Le SDK natif + consentement peuvent déclencher I/O, réseau et callbacks JNI.
// On attend une vraie fenêtre idle ET la fin du tunnel OAuth avant initialisation.
if (isCapacitorNativeRuntime()) {
  const scheduleAdMobAfterInteractive = (attempt = 0) => {
    const delay = attempt === 0 ? 6500 : 2500;
    window.setTimeout(() => {
      scheduleRuntimeIdle(() => {
        let authBusy = false;
        let navigating = false;
        try {
          authBusy =
            !!localStorage.getItem("msc_social_auth_pending_v1") ||
            /^#\/(?:auth|account)/i.test(String(window.location.hash || ""));
          navigating = document.documentElement.dataset.mscNavigating === "1";
        } catch {}

        if (isKidsRouteActive() || ((authBusy || navigating) && attempt < 40)) {
          scheduleAdMobAfterInteractive(attempt + 1);
          return;
        }

        void ensureNativeAdMobReady().then((status) => {
          try { (window as any).__mscAdMobStatus = status; } catch {}
        });
      }, { timeoutMs: 8000, fallbackDelayMs: 900 });
    }, delay);
  };
  scheduleAdMobAfterInteractive();
}

// OAuth Google/Facebook/X/Discord : écoute le deep link de retour Android.
if (isCapacitorNativeRuntime()) {
  initNativeSocialAuthBridge();
  initNativePersonalCloudBridge();
}

// Police dédiée aux noms des joueurs, appliquée globalement sur tous les écrans.
installPlayerNameTypography();

// retire explicitement les anciens HUD flottants injectés par d’anciens patchs
try {
  document.getElementById("dc-memory-hud")?.remove();
  document.getElementById("dc-mobile-memory-hud")?.remove();
} catch {}


function formatMb(bytes: number | null | undefined) {
  if (!bytes || !Number.isFinite(bytes)) return "?";
  return String(Math.round((bytes / 1024 / 1024) * 10) / 10);
}


function startMemoryDiagnosticsSampler() {
  if (typeof window === "undefined") return;

  let lastPersistAt = 0;
  let cancelIdle: (() => void) | null = null;

  const update = (force = false) => {
    try {
      if (isRuntimeHidden()) return;

      const perf: any = performance as any;
      const mem = perf?.memory;
      const used = mem?.usedJSHeapSize ?? null;
      const limit = mem?.jsHeapSizeLimit ?? null;
      const usedNum = used ? used / 1024 / 1024 : NaN;
      const limitNum = limit ? limit / 1024 / 1024 : NaN;
      const critical = Number.isFinite(limitNum) && Number.isFinite(usedNum) && limitNum > 0 && usedNum > limitNum * 0.85;

      // PERF V68: the app previously performed synchronous localStorage reads,
      // JSON parse/stringify and writes every 2 seconds, even while a dart was
      // being entered. Keep emergency memory warnings, but never compete with
      // gameplay for routine diagnostics.
      if (!force && isGameplayRuntime() && !critical) return;
      const now = Date.now();
      if (!force && !critical && now - lastPersistAt < 30_000) return;
      lastPersistAt = now;

      cancelIdle?.();
      cancelIdle = scheduleRuntimeIdle(() => {
        try {
          let storeMb = "?";
          try {
            const raw = localStorage.getItem("dc_last_store_size_v1");
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed?.mb != null) storeMb = String(parsed.mb);
            }
          } catch {}

          const route = (() => {
            try { return window.location.hash || window.location.pathname || "/"; }
            catch { return "/"; }
          })();
          const usedMb = formatMb(used);
          const limitMb = formatMb(limit);

          try {
            localStorage.setItem("dc_memory_diag_v1", JSON.stringify({
              at: Date.now(), usedBytes: used, limitBytes: limit,
              usedMB: usedMb, limitMB: limitMb, storeMB: storeMb, route,
            }));
          } catch {}

          if (critical) {
            try {
              localStorage.setItem("dc_last_memory_warning_v1", JSON.stringify({
                at: Date.now(), usedMB: Math.round(usedNum * 10) / 10,
                limitMB: Math.round(limitNum * 10) / 10, route,
              }));
            } catch {}
          }
        } catch {}
      }, { timeoutMs: critical ? 500 : 5000, fallbackDelayMs: critical ? 0 : 250 });
    } catch {}
  };

  update(true);
  const constrained = isConstrainedRuntimeDevice();
  // SAFE V14: this sampler is diagnostic-only, so slow it down on phones. It
  // never blocks or cancels application/statistics work.
  window.setInterval(() => update(false), constrained ? 30_000 : 10_000);
}

startMemoryDiagnosticsSampler();


// One-shot startup cleanup for stale SW/cache states after deploy.
// Triggered only when URL has ?purge=1 or localStorage flag dc_force_purge_sw=1.
async function startupHardResetIfRequested() {
  try {
    const url = new URL(window.location.href);
    const byQuery = url.searchParams.get("purge") === "1";
    const byFlag = localStorage.getItem("dc_force_purge_sw") === "1";
    if (!byQuery && !byFlag) return false;

    // OFFLINE-FIRST V206: une demande de réparation héritée ne doit JAMAIS
    // détruire le dernier shell utilisable pendant une coupure réseau. Elle
    // restera en attente et sera traitée au prochain démarrage réellement online.
    if (!shouldAttemptRemoteWork()) {
      try {
        localStorage.setItem("dc_deferred_sw_purge_v1", JSON.stringify({ at: Date.now(), byQuery, byFlag }));
      } catch {}
      return false;
    }

    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister().catch(() => {})));
    }

    if (typeof caches !== "undefined" && (caches as any).keys) {
      const keys = await (caches as any).keys();
      await Promise.all(keys.map((key: string) => caches.delete(key)));
    }

    localStorage.removeItem("dc_force_purge_sw");
    url.searchParams.delete("purge");
    url.searchParams.set("r", String(Date.now()));
    window.location.replace(url.toString());
    return true;
  } catch {
    return false;
  }
}


function isSamsungTvPublicShellRequest() {
  if (typeof window === "undefined") return false;
  try {
    const hash = String(window.location.hash || "").toLowerCase();
    const pathname = String(window.location.pathname || "").toLowerCase();
    return hash === "#/tv" || hash === "#/tv/" || hash.startsWith("#/tv/") || pathname === "/tv" || pathname.startsWith("/tv/");
  } catch {
    return false;
  }
}

// ---- ONLINE V9.1 / DEPLOY FIX: hard recovery for stale Vite chunks ----
// Quand Cloudflare + Service Worker gardent un ancien index qui pointe vers un
// chunk supprimé (ex: StatsHub-xxxx.js), on purge vraiment SW/CacheStorage
// avant reload. Sans ça le navigateur recharge la même référence morte.
const DC_CHUNK_HARD_RECOVER_TS_KEY = "dc_chunk_hard_recover_ts_v1";

async function hardRecoverFromChunkFailure(reason: any) {
  try { rememberChunkFailure(reason); } catch {}

  // OFFLINE-FIRST V161 FIX: ne JAMAIS détruire le SW/cache lorsqu'il n'y a
  // pas de réseau. Un chunk manquant hors ligne doit rester une erreur locale
  // récupérable; purger CacheStorage ici provoquait ensuite ERR_INTERNET_DISCONNECTED.
  if (!shouldAttemptRemoteWork()) {
    try {
      localStorage.setItem("dc_offline_chunk_failure_v1", JSON.stringify({
        at: Date.now(),
        message: String(reason?.message || reason || "dynamic import offline failure"),
      }));
    } catch {}
    return;
  }

  const now = Date.now();
  let last = 0;
  try { last = Number(localStorage.getItem(DC_CHUNK_HARD_RECOVER_TS_KEY) || "0") || 0; } catch {}

  // Une seule récupération par fenêtre de 20 s : une URL de chunk
  // réellement indisponible ne doit pas déclencher une boucle de rechargement.
  // Ne pas activer le safe mode pour une simple erreur de déploiement.
  if (last && now - last < 20_000) return;
  try { localStorage.setItem(DC_CHUNK_HARD_RECOVER_TS_KEY, String(now)); } catch {}

  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister().catch(() => {})));
    }
  } catch {}

  try {
    if (typeof caches !== "undefined" && (caches as any).keys) {
      const keys = await (caches as any).keys();
      await Promise.all(keys.map((key: string) => caches.delete(key).catch(() => false)));
    }
  } catch {}

  try { sessionStorage.removeItem("dc:chunk-reload"); } catch {}
  try { sessionStorage.removeItem("dc_sb_recover_once_v1"); } catch {}
  try { sessionStorage.removeItem("dc_dyn_import_recover_once_v1"); } catch {}

  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("purge");
    url.searchParams.set("sb", String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

// Vite emits this event before a missing lazy chunk becomes a React crash.
// Recover the app shell (SW and code caches only), never the user data.
try {
  window.addEventListener("vite:preloadError", (event: Event) => {
    const payload = (event as Event & { payload?: unknown }).payload || event;
    // Leave the rejection to the optional audio caller instead of reloading MSS.
    if (isOptionalCollectibleSoundLoadError(payload)) return;
    if (!shouldAttemptRemoteWork()) return;
    event.preventDefault();
    void hardRecoverFromChunkFailure(payload);
  });
} catch {}

// ---- PATCH: one-shot recovery for Vite lazy chunk load errors (Cloudflare cache mismatch, etc.) ----
try {
  const KEY = "dc:chunk-reload";
  const shouldReloadOnce = (msg: string) => {
    const m = (msg || "").toLowerCase();
    return (
      m.includes("failed to fetch dynamically imported module") ||
      m.includes("error loading dynamically imported module") ||
      m.includes("dynamically imported module") ||
      m.includes("loading chunk") ||
      m.includes("chunkloaderror") ||
      m.includes("importing a module script failed")
    );
  };

  window.addEventListener("error", (e: any) => {
    const message = String(e?.message || e?.error?.message || "");
    if (isOptionalCollectibleSoundLoadError(message) || !shouldReloadOnce(message)) return;
    try { e.preventDefault?.(); } catch {}
    void hardRecoverFromChunkFailure(message);
  });

  window.addEventListener("unhandledrejection", (e: any) => {
    const message = String(e?.reason?.message || e?.reason || "");
    if (isOptionalCollectibleSoundLoadError(message) || !shouldReloadOnce(message)) return;
    try { e.preventDefault?.(); } catch {}
    void hardRecoverFromChunkFailure(message);
  });
} catch {}
// ---- END PATCH ----


// ============================================================
// Dynamic import recovery (WebContainer/StackBlitz hardening)
// - If Vite serves stale module URLs (App.tsx?t=...), the dynamic import can fail.
// - We attempt a ONE-SHOT recovery: unregister SW + clear CacheStorage + reload with cache-buster.
// ============================================================
const DC_DYN_IMPORT_RECOVER_KEY = "dc_dyn_import_recover_once_v1";

const DC_DYN_IMPORT_FAIL_COUNT_KEY = "dc_dyn_import_fail_count_v1";
const DC_LAST_CHUNK_ERROR_KEY = "dc_last_chunk_error_v1";

function getDynImportFailCount() {
  try {
    return Number(sessionStorage.getItem(DC_DYN_IMPORT_FAIL_COUNT_KEY) || "0") || 0;
  } catch {
    return 0;
  }
}

function setDynImportFailCount(v: number) {
  try {
    sessionStorage.setItem(DC_DYN_IMPORT_FAIL_COUNT_KEY, String(v));
  } catch {}
}

function rememberChunkFailure(err: any) {
  try {
    const msg = String(err?.message || err?.reason?.message || err || "");
    localStorage.setItem(
      DC_LAST_CHUNK_ERROR_KEY,
      JSON.stringify({
        at: Date.now(),
        href: location.href,
        ua: navigator.userAgent,
        message: msg,
      })
    );
  } catch {}
}

function isDynImportFail(x: any) {
  const msg = String(x?.message || x?.reason?.message || x || "");
  return (
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("Importing a module script failed") ||
    msg.includes("dynamically imported module") ||
    msg.includes("ChunkLoadError")
  );
}


// WebContainer/Firefox : certains modules HMR restent servis avec un ancien
// cache-buster et provoquent un SyntaxError alors que les sources TSX locales
// sont valides. Un SEUL nouvel essai d'URL en DEV, sans effacer les données.
const DC_DEV_SYNTAX_RECOVERY_KEY = "dc_dev_syntax_retry_v51";
function isDevModuleSyntaxError(error: any): boolean {
  if (!import.meta.env.DEV) return false;
  const message = String(error?.message || error || "");
  return (error?.name === "SyntaxError" || /syntaxerror/i.test(message)) &&
    /(expected expression|unexpected token|unexpected identifier|invalid or unexpected token|got ['"`}]|doesn't provide an export named)/i.test(message);
}
function recoverDevModuleSyntaxOnce(error: any): boolean {
  if (!isDevModuleSyntaxError(error)) return false;
  try {
    if (sessionStorage.getItem(DC_DEV_SYNTAX_RECOVERY_KEY) === "1") return false;
    sessionStorage.setItem(DC_DEV_SYNTAX_RECOVERY_KEY, "1");
    const url = new URL(window.location.href);
    url.searchParams.set("sb", String(Date.now()));
    window.location.replace(url.toString());
    return true;
  } catch { return false; }
}

async function recoverDynamicImportOnce() {
  try {
    // OFFLINE-FIRST V161 FIX: en mode avion, ne jamais déclencher de reload
    // cache-bust ni programmer une purge des Service Workers/caches.
    if (!shouldAttemptRemoteWork()) {
      try {
        localStorage.setItem("dc_offline_dyn_import_failure_v1", JSON.stringify({ at: Date.now() }));
      } catch {}
      return false;
    }

    const failCount = getDynImportFailCount() + 1;
    setDynImportFailCount(failCount);

    // 1er échec : reload avec cache-buster
    if (failCount === 1) {
      if (sessionStorage.getItem(DC_DYN_IMPORT_RECOVER_KEY) === "1") return false;
      sessionStorage.setItem(DC_DYN_IMPORT_RECOVER_KEY, "1");
      try {
        const u = new URL(window.location.href);
        u.searchParams.set("sb", String(Date.now()));
        window.location.replace(u.toString());
      } catch {
        window.location.reload();
      }
      return true;
    }

    // 2e échec : force purge SW/caches
    try {
      localStorage.setItem("dc_force_purge_sw", "1");
    } catch {}
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("purge", "1");
      u.searchParams.set("sb", String(Date.now()));
      window.location.replace(u.toString());
    } catch {
      window.location.reload();
    }
    return true;
  } catch {
    return false;
  }
}


// ❌ IMPORTANT: NE PAS WRAPPER AuthOnlineProvider ICI
// ✅ Il doit être UNIQUEMENT dans App.tsx (un seul provider global)

// ✅ CRASH LOGGER (affiche l’erreur à l'écran)
(function attachCrashOverlay() {
  if (typeof window === "undefined") return;

  // ============================================================
  // StackBlitz / WebContainer hardening
  // - Au refresh en "Open in new tab", Vite peut invalider des chunks
  //   (dynamic import failed) et l'app reste blanche.
  // - On tente une récupération "une seule fois" : purge SW/caches +
  //   reload avec cache-buster.
  // ============================================================
  const SB_RECOVER_KEY = "dc_sb_recover_once_v1";

  // Reuse global helper
  const _isDynImportFail = (x: any) => {
    const msg = String(x?.message || x?.reason?.message || x || "");
    return (
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("Importing a module script failed") ||
      msg.includes("dynamically imported module") ||
      msg.includes("ChunkLoadError")
    );
  };

  const recoverOnce = async () => {
    try {
      if (sessionStorage.getItem(SB_RECOVER_KEY) === "1") return;
      sessionStorage.setItem(SB_RECOVER_KEY, "1");

      // Purge best-effort : SW + CacheStorage (si dispo)
      try {
        if ("serviceWorker" in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
        }
      } catch {}
      try {
        if (typeof caches !== "undefined" && (caches as any).keys) {
          const keys = await (caches as any).keys();
          await Promise.all(keys.map((k: string) => caches.delete(k)));
        }
      } catch {}

      // Reload avec cache-buster (préserve hash)
      try {
        const u = new URL(window.location.href);
        u.searchParams.set("sb", String(Date.now()));
        window.location.replace(u.toString());
      } catch {
        window.location.reload();
      }
    } catch {}
  };

  const show = (title: string, err: any) => {
    try {
      // Le logger reste actif, mais une erreur non fatale ne doit pas masquer
      // toute l'application déjà rendue par un écran noir permanent.
      if (document.getElementById("root")?.childElementCount) return;
      if (document.getElementById("dc-fatal-error-overlay")) return;
      const el = document.createElement("pre");
      el.id = "dc-fatal-error-overlay";
      el.style.cssText =
        "position:fixed;inset:0;z-index:999999;background:#0b0b0f;color:#fff;padding:12px;white-space:pre-wrap;overflow:auto;font:12px/1.35 ui-monospace,Menlo,Consolas;";
      el.textContent =
        `[${title}]\n` +
        (err?.stack || err?.message || String(err)) +
        "\n\nURL:\n" +
        String(location.href);
      document.body.appendChild(el);
    } catch {}
  };

  window.addEventListener("error", (e: any) => {
    const payload = e?.error || e?.message || e;
    if (isOptionalCollectibleSoundLoadError(payload)) return;
    try {
      localStorage.setItem("dc_last_runtime_error_v1", JSON.stringify({ at: Date.now(), type: "error", message: String(payload?.message || payload || ""), stack: String(payload?.stack || ""), href: location.href }));
    } catch {}
    if (_isDynImportFail(payload)) {
      try { e.preventDefault?.(); } catch {}
      void hardRecoverFromChunkFailure(payload);
      return;
    }
    if (recoverDevModuleSyntaxOnce(payload)) {
      try { e.preventDefault?.(); } catch {}
      return;
    }
    show("window.error", payload);
  });
  window.addEventListener("unhandledrejection", (e: any) => {
    const payload = e?.reason || e;
    if (isOptionalCollectibleSoundLoadError(payload)) return;
    try {
      localStorage.setItem("dc_last_runtime_error_v1", JSON.stringify({ at: Date.now(), type: "unhandledrejection", message: String(payload?.message || payload || ""), stack: String(payload?.stack || ""), href: location.href }));
    } catch {}
    if (_isDynImportFail(payload)) {
      try { e.preventDefault?.(); } catch {}
      void hardRecoverFromChunkFailure(payload);
      return;
    }
    show("unhandledrejection", payload);
  });
})();

/* ============================================================
   SAFE MODE (si crash au boot -> on coupe SW + purge caches)
============================================================ */
const SAFE_MODE_KEY = "dc_safe_mode_v1";

function setSafeMode(v: boolean) {
  try {
    localStorage.setItem(SAFE_MODE_KEY, v ? "1" : "0");
  } catch {}
}
function isSafeMode(): boolean {
  try {
    return localStorage.getItem(SAFE_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

/* ============================================================
   SW/CACHES UTILITIES
============================================================ */
const CONTENT_PACK_CACHE_NAME = "mss-content-packs-v3";
const NATIVE_CONTENT_PACK_SW_URL = "/content-packs-sw.js";

// Supprimer uniquement les caches de CODE. Les caches de packs médias et les
// tuiles cartographiques doivent survivre à une réparation technique / HMR.
// Ces préfixes sont alignés sur public/sw.js et content-packs-sw.js.
function isAppCodeCacheName(name: string): boolean {
  return name.startsWith("dc-sw-") || name.startsWith("dc-app-") ||
    name.startsWith("dc-precache-") || name.startsWith("workbox-precache-");
}

async function clearAppCodeCachesOnly() {
  try {
    if (typeof caches !== "undefined" && typeof caches.keys === "function") {
      const names = await caches.keys();
      await Promise.all(names.filter(isAppCodeCacheName).map((name) => caches.delete(name).catch(() => false)));
    }
  } catch {}
}

async function disableAllServiceWorkersAndCaches() {
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
    }
  } catch {}
  // Ne jamais effacer mss-content-packs-* / mss-map-tiles-* ou les données IndexedDB.
  await clearAppCodeCachesOnly();
}

// Le bouton « Mode sans cache » doit agir AVANT import("./App") : auparavant
// le Service Worker n'était arrêté qu'APRÈS un rendu React déjà impossible.
const DC_SAFE_BOOT_RETRY_KEY = "dc_safe_boot_sw_retry_v52";
async function prepareSafeBootBeforeAppImport(): Promise<boolean> {
  if (!isSafeMode()) return false;
  let controlled = false;
  try { controlled = !!navigator.serviceWorker?.controller; } catch {}
  await disableAllServiceWorkersAndCaches();
  if (!controlled) return false;
  try {
    if (sessionStorage.getItem(DC_SAFE_BOOT_RETRY_KEY) === "1") return false;
    sessionStorage.setItem(DC_SAFE_BOOT_RETRY_KEY, "1");
    const url = new URL(window.location.href);
    url.searchParams.set("sb", String(Date.now()));
    window.location.replace(url.toString());
    return true;
  } catch { return false; }
}

// En développement StackBlitz, un ancien /sw.js peut intercepter les fichiers
// TSX/Vite avant que React ait rendu la première frame. La désinscription qui se
// produisait APRÈS le rendu arrivait alors trop tard. Une seule reprise de page
// est nécessaire si ce Service Worker contrôle effectivement l'onglet.
const DC_DEV_SW_BOOT_RETRY_KEY = "dc_dev_sw_boot_retry_v52";
async function recoverDevServiceWorkerBeforeAppImport(): Promise<boolean> {
  if (!import.meta.env.DEV || isCapacitorNativeRuntime() || !shouldAttemptRemoteWork()) return false;
  if (!("serviceWorker" in navigator)) return false;
  let controller: ServiceWorker | null = null;
  try { controller = navigator.serviceWorker.controller; } catch {}
  if (!controller) return false;
  try {
    const script = new URL(controller.scriptURL, window.location.href);
    if (script.origin !== window.location.origin || !/\/sw\.js$/i.test(script.pathname)) return false;
    if (sessionStorage.getItem(DC_DEV_SW_BOOT_RETRY_KEY) === "1") return false;
    sessionStorage.setItem(DC_DEV_SW_BOOT_RETRY_KEY, "1");
    await disableAllServiceWorkersAndCaches();
    const url = new URL(window.location.href);
    url.searchParams.set("sb", String(Date.now()));
    window.location.replace(url.toString());
    return true;
  } catch { return false; }
}

async function prepareNativeContentPackServiceWorker() {
  // Le bundle applicatif reste local dans Capacitor : aucun cache de chunks Vite.
  // Seuls les médias externalisés utilisent un SW dédié afin que <img>/<video>
  // puissent relire CacheStorage, y compris hors ligne.
  if (!("serviceWorker" in navigator)) {
    console.warn("⚠️ Native Capacitor: Service Worker indisponible, packs hors ligne désactivés");
    return;
  }

  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    let contentPackReg: ServiceWorkerRegistration | null = null;

    for (const reg of regs) {
      const scriptUrl = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || "";
      if (scriptUrl.endsWith(NATIVE_CONTENT_PACK_SW_URL)) contentPackReg = reg;
      else await reg.unregister().catch(() => false);
    }

    // Supprime les vieux caches PWA/chunks mais CONSERVE les packs téléchargés.
    try {
      if (typeof caches !== "undefined" && (caches as any).keys) {
        const keys = await (caches as any).keys();
        await Promise.all(
          keys
            .filter((key: string) => key !== CONTENT_PACK_CACHE_NAME)
            .map((key: string) => caches.delete(key).catch(() => false)),
        );
      }
    } catch {}

    if (!contentPackReg) {
      contentPackReg = await navigator.serviceWorker.register(NATIVE_CONTENT_PACK_SW_URL, {
        scope: "/",
        updateViaCache: "none",
      });
    } else if (shouldAttemptRemoteWork()) {
      // OFFLINE-FIRST W3: la vérification réseau du script SW ne doit jamais
      // participer au boot en mode avion. Le SW existant reste utilisable.
      try { await contentPackReg.update(); } catch {}
    }

    try { await navigator.serviceWorker.ready; } catch {}

    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          navigator.serviceWorker.removeEventListener("controllerchange", finish);
          resolve();
        };
        navigator.serviceWorker.addEventListener("controllerchange", finish, { once: true });
        window.setTimeout(finish, 1200);
      });
    }

    console.log("✅ Native Capacitor: Content Pack Service Worker actif");
  } catch (error) {
    console.warn("⚠️ Native Content Pack SW impossible", error);
  }
}

/* ============================================================
   ONE-SHOT PURGE (même sans crash)
   -> exécute UNE fois: unregister SW + delete caches + reload
   -> utile quand l'app est bloquée (pending / navigation morte)
============================================================ */
const SW_PURGE_ONCE_KEY = "dc_sw_purge_once_v1";

async function purgeSWAndCachesOnce() {
  try {
    // évite boucle de reload
    if (localStorage.getItem(SW_PURGE_ONCE_KEY) === "1") return;

    // marque avant purge pour ne pas boucler si reload foire
    localStorage.setItem(SW_PURGE_ONCE_KEY, "1");

    await disableAllServiceWorkersAndCaches();

    // reload dur
    window.location.reload();
  } catch (e) {
    console.warn("[SW] purge once failed:", e);
  }
}

/* ============================================================
   UI boot screens
============================================================ */
// MSS V7(51) — écran de récupération sans HTML exécutable ni purge de données.
// Ne JAMAIS effacer History V4, profils, réglages, bots ou bases IndexedDB
// pour récupérer une erreur de module/syntaxe au démarrage.
function escapeBootText(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function recoverBootCodeCacheOnly() {
  // Réparation volontaire : n'affecte ni les profils, ni les historiques,
  // ni IndexedDB, ni les caches médias/tuiles hors ligne.
  await disableAllServiceWorkersAndCaches();
  setSafeMode(false);
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("sb", String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

function bindBootScreenActions(el: HTMLElement) {
  // addEventListener au lieu d'injecter des scripts dans onclick="..." :
  // l'ancien script contenait des guillemets qui rompaient l'attribut HTML,
  // laissant apparaître du JavaScript à l'écran.
  el.querySelectorAll<HTMLElement>("[data-msc-boot-action]").forEach((control) => {
    control.addEventListener("click", () => {
      const action = control.dataset.mscBootAction;
      if (action === "retry") {
        setSafeMode(false);
        window.location.reload();
      } else if (action === "copy") {
        // Copier le rapport n'ouvre aucune page et n'altère aucune donnée.
        const text = String(el.querySelector<HTMLElement>("[data-msc-boot-report]")?.textContent || "");
        if (text && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(text).catch(() => {});
        }
      } else if (action === "safe") {
        setSafeMode(true);
        window.location.reload();
      } else if (action === "cache") {
        control.setAttribute("aria-busy", "true");
        void recoverBootCodeCacheOnly();
      }
    });
  });
}

const BOOT_BUTTON_STYLE = `
  display:inline-flex;justify-content:center;align-items:center;
  margin:8px 8px 0 0;border-radius:999px;padding:10px 14px;
  border:1px solid rgba(255,255,255,.14);font-weight:850;
  background:linear-gradient(180deg,#ffc63a,#ffaf00);
  color:#1b1508;cursor:pointer;`;

function bootScreen(title: string, msg: string) {
  const el = document.getElementById("root") || document.body;
  el.innerHTML = `
    <div style="min-height:100vh;padding:14px;background:#0b0b10;color:#fff;
      font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">
      <div style="font-size:18px;font-weight:900;margin-bottom:10px;">${escapeBootText(title)}</div>
      <div style="opacity:.85;font-size:13px;margin-bottom:10px;">${escapeBootText(msg)}</div>
      <button type="button" data-msc-boot-action="retry" style="${BOOT_BUTTON_STYLE}">Recharger (mode normal)</button>
      <button type="button" data-msc-boot-action="cache" style="${BOOT_BUTTON_STYLE}">Relancer sans cache technique</button>
      <div style="font-size:12px;opacity:.7;margin-top:12px;">Profils, historique et réglages conservés.</div>
    </div>`;
  bindBootScreenActions(el);
}

function bootCrashScreen(payload: any) {
  const format = (e: any) => {
    try {
      if (!e) return "Erreur inconnue";
      if (typeof e === "string") return e;
      if (e?.stack) return String(e.stack);
      if (e?.message) return String(e.message);
      return JSON.stringify(e, null, 2);
    } catch {
      return String(e);
    }
  };
  // Conserver le NOM et le MESSAGE distinctement. Sous Firefox, une stack
  // peut ne contenir que "@.../LangContext.tsx:ligne:colonne" : auparavant
  // cette adresse masquait la vraie raison de l'erreur.
  const errorName = String(payload?.name || "Error");
  const errorMessage = String(payload?.message || (typeof payload === "string" ? payload : "Erreur sans message"));
  const errorStack = format(payload);
  const msg = `${errorName}: ${errorMessage}${errorStack && errorStack !== errorMessage ? `\n\n${errorStack}` : ""}`;
  // Un SyntaxError (ou un import Vite transitoire) ne doit pas activer
  // automatiquement SAFE MODE : cela masquerait la page après correction.
  try {
    localStorage.setItem("dc_last_boot_crash_v1", JSON.stringify({ at: Date.now(), msg }, null, 2));
  } catch {}

  const el = document.getElementById("root") || document.body;
  el.innerHTML = `
    <div style="min-height:100vh;padding:14px;background:#0b0b10;color:#fff;
      font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;">
      <div style="font-size:18px;font-weight:900;margin-bottom:10px;">💥 CRASH CAPTURÉ (BOOT)</div>
      <div style="opacity:.85;font-size:13px;margin-bottom:10px;">
        Erreur au chargement. Un rechargement ne supprime aucune donnée de jeu.
      </div>
      <pre data-msc-boot-report="1" style="white-space:pre-wrap;word-break:break-word;background:rgba(255,255,255,.06);
        padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,.12);">${escapeBootText(msg)}</pre>
      <button type="button" data-msc-boot-action="copy" style="${BOOT_BUTTON_STYLE}">Copier le rapport</button>
      <button type="button" data-msc-boot-action="retry" style="${BOOT_BUTTON_STYLE}">Recharger</button>
      <button type="button" data-msc-boot-action="safe" style="${BOOT_BUTTON_STYLE}">Mode sans cache (safe mode)</button>
      <button type="button" data-msc-boot-action="cache" style="${BOOT_BUTTON_STYLE}">Réparer le cache technique</button>
      <div style="font-size:12px;opacity:.7;margin-top:12px;">Aucune suppression des profils, historiques, parties ou bases locales.</div>
    </div>`;
  bindBootScreenActions(el);
}

/* ============================================================
   Service Worker policy (avec SAFE MODE)
============================================================ */
async function registerServiceWorkerProd() {
  // ✅ si SAFE MODE : on coupe tout et on affiche écran
  if (isSafeMode()) {
    await disableAllServiceWorkersAndCaches();
    bootScreen(
      "🧯 SAFE MODE",
      "Service Worker + caches désactivés (anti crash). Si l’app marche ici, le problème venait du SW/cache."
    );
    return;
  }

  if (!("serviceWorker" in navigator)) return;

  const installProdServiceWorker = async () => {
    try {
      // 1) Désenregistre tout SW hérité (sauf /sw.js)
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs
          .filter((r) => !r.active?.scriptURL.endsWith("/sw.js"))
          .map((r) => r.unregister().catch(() => {}))
      );

      // 2) Enregistre le SW unique
      const reg = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
      // ✅ MOBILE V6 : demande immédiatement au navigateur de vérifier /sw.js.
      try { await reg.update(); } catch {}

      // 3) Si une nouvelle version est trouvée → skipWaiting
      reg.addEventListener("updatefound", () => {
        const nw = reg.installing;
        nw?.addEventListener("statechange", () => {
          if (nw.state === "installed" && navigator.serviceWorker.controller) {
            reg.waiting?.postMessage({ type: "SKIP_WAITING" });
          }
        });
      });

      // 4) controllerchange → reload
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        window.location.reload();
      });

      // OFFLINE-FIRST W9: une fois le SW actif, redemande un pré-cache du
      // manifest complet. C'est non bloquant et garantit que les chunks lazy
      // du build courant sont présents avant une coupure réseau ultérieure.
      const requestFullOfflineCache = () => {
        // Sur mobile, l'énorme pré-cache de toutes les routes lazy entre en
        // concurrence avec la navigation et les accès à IndexedDB.
        // Le pré-cache de base du Service Worker reste inchangé.
        if (isConstrainedRuntimeDevice() || !shouldAttemptRemoteWork()) return;
        void navigator.serviceWorker.ready.then((readyReg) => {
          try {
            (readyReg.active || reg.active || reg.waiting)?.postMessage({ type: "PRECACHE_APP_SHELL" });
          } catch {}
        }).catch(() => {});
      };
      requestFullOfflineCache();
      window.addEventListener("online", requestFullOfflineCache, { passive: true });

      console.log("✅ Service Worker enregistré :", reg.scope);
    } catch (err) {
      console.warn("⚠️ SW register error", err);
    }
  };

  // OFFLINE-FIRST V206: cette fonction est déjà déclenchée APRÈS le premier
  // rendu React. Attendre encore window.load retarde inutilement l'installation
  // (et peut dépendre d'assets externes comme OpenCV). On enregistre donc le SW
  // immédiatement, sans jamais bloquer l'UI.
  void installProdServiceWorker();
}

async function devUnregisterSW() {
  // ✅ DEV: on désactive TOUJOURS le SW + caches (évite 2 SW actifs, vieux chunks, intro bloquée)
  await disableAllServiceWorkersAndCaches();
}

/* ============================================================
   DEBUG
============================================================ */
(async () => {
  (window as any).dumpStore = async () => {
    const { loadStore } = await import("./lib/storage");
    const s = await loadStore<any>();
    console.log("STORE =", s);
    console.log("statsByPlayer =", s?.statsByPlayer);
    console.log(
      "Dernier summary =",
      Array.isArray(s?.history) ? s.history[s.history.length - 1]?.summary : undefined
    );
    return s;
  };
})();

/* ============================================================
   BOOT
============================================================ */
(async () => {
  try {
    if (await startupHardResetIfRequested()) return;
    const safeBootRequested = isSafeMode();
    if (await prepareSafeBootBeforeAppImport()) return;
    if (!safeBootRequested && await recoverDevServiceWorkerBeforeAppImport()) return;

    // ✅ FIX: NE PLUS purger automatiquement au boot
    // (Stackblitz "Open in new tab" change d'origine → purge+reload → écran blanc/perçu comme gel)
    //
    // Pour forcer une purge ONE-SHOT :
    // - ajoute ?purge=1 à l'URL
    // - OU mets localStorage.setItem("dc_force_purge_sw","1") puis reload
    //
    // ✅ FIX: purge=1 ne doit JAMAIS boucler → on retire ?purge=1 avant reload + garde-fou SW_PURGE_ONCE_KEY
    const purgeInfo = (() => {
      try {
        const u = new URL(window.location.href);
        const byQuery = u.searchParams.get("purge") === "1";
        const byFlag = localStorage.getItem("dc_force_purge_sw") === "1";
        return { byQuery, byFlag, url: u };
      } catch {
        return { byQuery: false, byFlag: false, url: null as any };
      }
    })();

    if ((purgeInfo.byQuery || purgeInfo.byFlag) && shouldAttemptRemoteWork()) {
      try {
        // Si déjà purgé une fois → on enlève ?purge=1 et on continue le boot normal
        if (localStorage.getItem(SW_PURGE_ONCE_KEY) === "1") {
          try {
            if (purgeInfo.url) {
              purgeInfo.url.searchParams.delete("purge");
              window.history.replaceState({}, "", purgeInfo.url.toString());
            }
            localStorage.removeItem("dc_force_purge_sw");
          } catch {}
        } else {
          // Première fois seulement : purge puis reload (SANS ?purge=1)
          localStorage.setItem(SW_PURGE_ONCE_KEY, "1");
          localStorage.removeItem("dc_force_purge_sw");

          await disableAllServiceWorkersAndCaches();

          try {
            if (purgeInfo.url) {
              purgeInfo.url.searchParams.delete("purge");
              window.history.replaceState({}, "", purgeInfo.url.toString());
            }
          } catch {}

          window.location.reload();
          return;
        }
      } catch {}
    }

    // OFFLINE-FIRST W3 — aucun Service Worker / cache distant dans le chemin
    // critique. Capacitor contient déjà l'application complète dans l'APK/AAB.
    // Les SW (packs natifs / PWA) sont initialisés APRES le premier rendu.
    const schedulePostRenderServiceWorkerBootstrap = () => {
      // Une session demandée en mode sans cache n'enregistre pas de nouveau SW
      // immédiatement après l'avoir désinstallé.
      if (safeBootRequested) return;
      window.setTimeout(() => {
        void (async () => {
          try {
            if (isCapacitorNativeRuntime()) {
              await prepareNativeContentPackServiceWorker();
            } else if (import.meta.env.PROD) {
              await registerServiceWorkerProd();
            } else {
              await devUnregisterSW();
            }
          } catch (error) {
            console.warn("[boot] post-render Service Worker bootstrap skipped", error);
          }
        })();
      }, 0);
    };

    const container = document.getElementById("root");
    if (!container) throw new Error("❌ Élément #root introuvable dans index.html");

    const renderRoot = (Component: React.ComponentType<any>) => {
      markBootPhase("render-requested");
      createRoot(container).render(
        <React.StrictMode>
          <BootGuard>
            <AsyncGuard>
              <ErrorBoundary>
                <React.Profiler id="AppRoot" onRender={recordReactFreezeCommit}>
                  <Component />
                </React.Profiler>
              </ErrorBoundary>
            </AsyncGuard>
          </BootGuard>
        </React.StrictMode>
      );
    };

    if (isSamsungTvPublicShellRequest()) {
      await import("./tv/samsung/samsung-tv.css");
      markBootPhase("import-start");
      let tvMod: any;
      try {
        tvMod = await import("./tv/samsung/SamsungTvApp");
      } catch (e) {
        if (isDynImportFail(e)) {
          try {
            tvMod = await import(/* @vite-ignore */ `./tv/samsung/SamsungTvApp?sb=${Date.now()}`);
          } catch {
            throw e;
          }
        } else {
          throw e;
        }
      }
      markBootPhase("import-ready");
      renderRoot(tvMod.default);
    } else {
      markBootPhase("import-start");
      let mod: any;
      try {
        mod = await import("./App");
      } catch (e) {
        // Fallback: cache-bust the module URL once (helps when Vite/WebContainer serves stale ?t=... URLs)
        if (isDynImportFail(e)) {
          try {
            mod = await import(/* @vite-ignore */ `./App?sb=${Date.now()}`);
          } catch {
            throw e;
          }
        } else {
          throw e;
        }
      }
      markBootPhase("import-ready");
      renderRoot(mod.default);
    }

    // Le rendu local est désormais prioritaire. La mécanique SW/cache démarre
    // ensuite sans pouvoir retarder l'accès aux jeux, profils, historique ou stats.
    schedulePostRenderServiceWorkerBootstrap();

    // Une fois un premier rendu réussi, on peut autoriser le prochain
    // démarrage normal. La session courante ne recrée pas le SW si elle était safe.
    setSafeMode(false);
    try { sessionStorage.removeItem(DC_SAFE_BOOT_RETRY_KEY); } catch {}
    setDynImportFailCount(0);
    try { sessionStorage.removeItem(DC_DYN_IMPORT_RECOVER_KEY); } catch {}
    // Ne pas lever le garde-fou SyntaxError avant les imports React lazy :
    // un second crash dans la même seconde ne doit pas relancer une boucle.
    window.setTimeout(() => {
      try { sessionStorage.removeItem(DC_DEV_SYNTAX_RECOVERY_KEY); } catch {}
    }, 30_000);
  } catch (e) {
    console.error("[BOOT CRASH]", e);

    // SyntaxError transitoire sous Vite/WebContainer : un seul essai sans purge.
    // Si l'erreur persiste, afficher NOM + MESSAGE + STACK pour un diagnostic
    // vérifiable : ne pas accuser LangContext.tsx sur la seule adresse de stack.
    if (recoverDevModuleSyntaxOnce(e)) return;

    // ✅ If the crash is a stale Vite chunk / dynamic import failure, try an automatic one-shot recovery.
    if (isDynImportFail(e)) {
      rememberChunkFailure(e);
      const recovered = await recoverDynamicImportOnce();
      if (recovered) return;
    }

    bootCrashScreen(e);
  }
})();