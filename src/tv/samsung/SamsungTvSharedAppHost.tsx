import * as React from "react";
import type { SamsungTvNativeAppBoot } from "./tvNativeAppBridge";
import type { ViewerLiveSnapshot } from "../../lib/viewer/types";
import { setSamsungTvNativeAppBoot } from "./tvNativeAppBridge";
import { applyViewerUiAction, installViewerTvGameplayRelay, type ViewerUiAction } from "../../lib/viewer/viewerUiActionBridge";
import { installResponsiveLayout } from "../../lib/responsiveLayout";
import "../../index.css";
import "../../styles/responsive-landscape.css";
import "./samsung-shared-app.css";
import tvViewportV243Css from "./samsung-tv-viewport-v243.css?inline";
import tvViewerSyncCss from "./samsung-tv-sync-v244.css?inline";

const AppRoot = React.lazy(() => import("../../App"));

type Props = {
  boot: SamsungTvNativeAppBoot;
  snapshot?: ViewerLiveSnapshot | null;
  onExit: () => void;
  onNavigate?: (tab: string, params?: any) => void;
  onRemoteAction?: (action: ViewerUiAction) => boolean;
};

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "a[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[role='button']:not([aria-disabled='true'])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function visible(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 1 || rect.height <= 1) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity || 1) <= 0.02) return false;
  let parent = el.parentElement;
  while (parent && parent !== document.body) {
    if (parent.getAttribute('aria-hidden') === 'true' || (parent as any).inert) return false;
    const pStyle = window.getComputedStyle(parent);
    if (pStyle.display === 'none' || pStyle.visibility === 'hidden') return false;
    parent = parent.parentElement;
  }
  return true;
}

function focusables() {
  const modal = Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"], dialog[open], [role="dialog"]'))
    .reverse().find(visible);
  const scope = modal || document;
  return Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(visible);
}

function center(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function scoreDirectionalCandidate(current: HTMLElement, candidate: HTMLElement, direction: "left" | "right" | "up" | "down") {
  const a = center(current);
  const b = center(candidate);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const primary = direction === "left" || direction === "right" ? Math.abs(dx) : Math.abs(dy);
  const secondary = direction === "left" || direction === "right" ? Math.abs(dy) : Math.abs(dx);
  const valid = direction === "left" ? dx < -2 : direction === "right" ? dx > 2 : direction === "up" ? dy < -2 : dy > 2;
  if (!valid) return Number.POSITIVE_INFINITY;
  return primary + secondary * 2.2;
}

function focusElement(el: HTMLElement | null) {
  if (!el) return;
  try { el.focus({ preventScroll: true }); } catch { try { el.focus(); } catch {} }
  try { el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" }); } catch {}
}

function RemoteFocusBridge({ onExit }: { onExit: () => void }) {
  const lastFocusedRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    const ensureFocus = () => {
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== document.body && visible(active)) {
        lastFocusedRef.current = active;
        return;
      }
      const first = focusables()[0] || null;
      focusElement(first);
      lastFocusedRef.current = first;
    };

    const timer = window.setTimeout(ensureFocus, 250);
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target !== document.body) lastFocusedRef.current = target;
    };

    const onKey = (event: KeyboardEvent) => {
      const key = String(event.key || "");
      const keyCode = Number((event as any).keyCode || (event as any).which || 0);
      const back = keyCode === 10009 || key === "BrowserBack" || key === "GoBack";
      if (back) {
        event.preventDefault();
        event.stopPropagation();

        // Réutiliser le vrai bouton Retour de l'application quand il existe.
        // Ainsi la télécommande suit exactement la navigation mobile/tablette
        // au lieu de sortir brutalement vers un second menu TV.
        const backCandidates = Array.from(document.querySelectorAll<HTMLElement>(
          '[data-mss-protected-control][aria-label], [role="button"][aria-label], [title]'
        )).filter(visible);
        const backControl = backCandidates.find((el) => {
          const label = `${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`.toLowerCase();
          return label.includes("retour") || label.includes("back");
        }) || null;
        if (backControl) {
          try { backControl.click(); } catch {}
          return;
        }

        onExit();
        return;
      }

      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter"].includes(key)) return;
      // Ne jamais détourner les flèches des champs de saisie du score et
      // des sélecteurs : c'est le jeu qui gère le curseur/la valeur.
      const focused = document.activeElement as HTMLElement | null;
      if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement ||
          focused instanceof HTMLSelectElement || focused?.isContentEditable) return;
      const items = focusables();
      if (!items.length) return;
      let active = document.activeElement as HTMLElement | null;
      if (!active || !items.includes(active)) active = lastFocusedRef.current && items.includes(lastFocusedRef.current) ? lastFocusedRef.current : items[0];

      // Le sélecteur de sports de l'application possède déjà sa propre navigation
      // gauche/droite. On la laisse vivre telle quelle lorsqu'un contrôle du
      // sélecteur a le focus, au lieu de superposer une seconde logique TV.
      if ((key === "ArrowLeft" || key === "ArrowRight") && active?.closest?.(".msc-game-select-page")) {
        return;
      }

      if (key === "Enter") {
        if (!active) return;
        // Les champs texte / nombre / select conservent leur comportement natif.
        if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement) return;
        event.preventDefault();
        event.stopPropagation();
        try { active.click(); } catch {}
        return;
      }

      const dir = key.replace("Arrow", "").toLowerCase() as "left" | "right" | "up" | "down";
      let best: HTMLElement | null = null;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const candidate of items) {
        if (candidate === active) continue;
        const score = scoreDirectionalCandidate(active, candidate, dir);
        if (score < bestScore) {
          bestScore = score;
          best = candidate;
        }
      }
      if (!best) return;
      event.preventDefault();
      event.stopPropagation();
      focusElement(best);
      lastFocusedRef.current = best;
    };

    // React menus sometimes expose entire selectable cards as a <div> rather
    // than a button. Give these surfaces a focus stop for the Samsung D-pad.
    const selectors = '.msc-game-select-tile, [data-mss-card-selectable="1"]';
    const promoteCards = () => {
      document.querySelectorAll<HTMLElement>(selectors).forEach((el) => {
        if (!el.hasAttribute('tabindex') && !el.matches(FOCUSABLE_SELECTOR)) {
          el.setAttribute('tabindex', '0');
          el.setAttribute('role', 'button');
        }
      });
    };
    promoteCards();
    const cardsObserver = new MutationObserver(() => promoteCards());
    cardsObserver.observe(document.body, { childList: true, subtree: true });

    window.addEventListener("focusin", onFocus, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(timer);
      cardsObserver.disconnect();
      window.removeEventListener("focusin", onFocus, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onExit]);

  return null;
}

function applySharedTvDomFlags() {
  try {
    document.documentElement.dataset.mssSamsungTvSharedApp = "1";
    document.documentElement.dataset.mscDevice = "tv";
    document.documentElement.dataset.mscOrientation = "landscape";
    document.documentElement.dataset.mscShortLandscape = "0";
    document.body.dataset.mssSamsungTvSharedApp = "1";
  } catch {}
}

function X01TurnMirrorBridge({ snapshot, enabled }: { snapshot?: ViewerLiveSnapshot | null; enabled: boolean }) {
  const turnRef = React.useRef<{ activeId: string; startScore: number; scores: Record<string, number>; busts: Record<string, number> } | null>(null);

  React.useEffect(() => {
    if (!enabled || !snapshot || String(snapshot.game || "").toLowerCase() !== "x01") {
      turnRef.current = null;
      return;
    }
    const players = Array.isArray(snapshot.players) ? snapshot.players : [];
    if (!players.length) return;
    const scores: Record<string, number> = {};
    const busts: Record<string, number> = {};
    for (const player of players as any[]) {
      const id = String(player?.id || "");
      if (!id) continue;
      scores[id] = Number(player?.score ?? 0);
      busts[id] = Number(player?.stats?.bust ?? 0);
    }
    const activeId = String(snapshot.activePlayerId || players.find((player: any) => player?.isActive)?.id || "");
    const previous = turnRef.current;
    if (!previous) {
      turnRef.current = { activeId, startScore: Number(scores[activeId] ?? 0), scores, busts };
      return;
    }

    const turnEnded = !!previous.activeId && (activeId !== previous.activeId || snapshot.phase === "finished");
    if (turnEnded) {
      const before = Number(previous.startScore ?? previous.scores[previous.activeId] ?? 0);
      const after = Number(scores[previous.activeId] ?? previous.scores[previous.activeId] ?? before);
      const scored = Math.max(0, Math.min(180, before - after));
      const bustIncreased = Number(busts[previous.activeId] ?? 0) > Number(previous.busts[previous.activeId] ?? 0);
      try {
        window.dispatchEvent(new CustomEvent("dc:x01v3:tv-score", {
          detail: { score: bustIncreased ? "BUST" : scored, source: "samsung-tv-mirror", at: Date.now() },
        }));
      } catch {}
      turnRef.current = { activeId, startScore: Number(scores[activeId] ?? 0), scores, busts };
      return;
    }

    turnRef.current = { ...previous, activeId, scores, busts };
  }, [enabled, snapshot?.updatedAt, snapshot?.phase, snapshot?.activePlayerId]);

  return null;
}

/** The phone owns the score; never label a local TV simulation as live. */
function ViewerLiveScoreHud({ snapshot, tab }: { snapshot?: ViewerLiveSnapshot | null; tab: string }) {
  const game = String(snapshot?.game || "").toLowerCase();
  const [now, setNow] = React.useState(Date.now);
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 4500);
    return () => window.clearInterval(timer);
  }, []);
  const fresh = !!snapshot?.updatedAt && now - Number(snapshot.updatedAt) < 12000;
  const active = /(?:_play|\.play)$|^(?:x01|cricket)$/.test(tab);
  const matches = !!game && (
    tab === String(snapshot?.meta?.tvRoute || "") ||
    tab.includes(game.replace(/_/g, "")) ||
    tab.replace(/_play.*$/, "").replace(/_/g, "") === game.replace(/_/g, "") ||
    (game === "x01" && tab.startsWith("x01")) ||
    (game === "killer" && tab.startsWith("killer"))
  );
  if (!active || !matches || !snapshot?.players?.length || snapshot.phase === "lobby") return null;
  const players = snapshot.players.slice(0, 12);
  return (
    <aside className="mss-tv-live-score-hud" aria-live="polite" aria-label="Scores synchronisés depuis le téléphone">
      <div className="mss-tv-live-score-head">
        <strong><span className={`mss-tv-live-pulse${fresh ? "" : " is-stale"}`} /> {fresh ? "LIVE" : "HORS LIGNE"} · {snapshot.title || game.toUpperCase()}</strong>
        <span>Scores du téléphone · {snapshot.phase === "finished" ? "TERMINÉ" : fresh ? "SYNCHRONISÉS" : "EN ATTENTE"}</span>
      </div>
      <div className="mss-tv-live-score-players">
        {players.map((player, index) => {
          const isActive = !!player.isActive || String(player.id) === String(snapshot.activePlayerId || "");
          return (
            <div className={`mss-tv-live-score-player${isActive ? " is-active" : ""}`} key={String(player.id || index)}>
              {player.avatarUrl && !String(player.avatarUrl).startsWith("data:") ? <img src={player.avatarUrl} alt="" /> : null}
              <span className="mss-tv-live-score-name">{player.name}</span>
              <strong>{player.score ?? "—"}</strong>
              {player.lives != null ? <small>♥ {player.lives}</small> : null}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

export default function SamsungTvSharedAppHost({ boot, snapshot, onExit, onNavigate, onRemoteAction }: Props) {
  const [activeTab, setActiveTab] = React.useState(String(boot.tab));
  const activeTabRef = React.useRef(activeTab);
  activeTabRef.current = activeTab;
  const [relayWarning, setRelayWarning] = React.useState("");
  React.useEffect(() => {
    if (boot.storeMode !== "mirror" || !onRemoteAction) return;
    return installViewerTvGameplayRelay(
      () => activeTabRef.current,
      onRemoteAction,
      () => {
        setRelayWarning("Téléphone hors ligne : score non envoyé");
        window.setTimeout(() => setRelayWarning(""), 3500);
      },
    );
  }, [boot.storeMode, onRemoteAction]);
  React.useEffect(() => {
    if (boot.storeMode !== "mirror") return;
    const onMirror = (event: Event) => {
      const action = (event as CustomEvent)?.detail?.action as ViewerUiAction | undefined;
      if (action) applyViewerUiAction(action, activeTabRef.current);
    };
    const onResult = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      if (detail?.ok !== false) return;
      setRelayWarning("Commande non appliquée sur le téléphone");
      window.setTimeout(() => setRelayWarning(""), 3500);
    };
    window.addEventListener("mss:samsung-tv:mirror-ui-action", onMirror as EventListener);
    window.addEventListener("mss:samsung-tv:action-result", onResult as EventListener);
    return () => {
      window.removeEventListener("mss:samsung-tv:mirror-ui-action", onMirror as EventListener);
      window.removeEventListener("mss:samsung-tv:action-result", onResult as EventListener);
    };
  }, [boot.storeMode]);

  React.useEffect(() => {
    const onPhoneRoute = (event: Event) => {
      const tab = String((event as CustomEvent)?.detail?.tab || "");
      if (tab) setActiveTab(tab);
    };
    window.addEventListener("mss:samsung-tv:apply-phone-route", onPhoneRoute as EventListener);
    return () => window.removeEventListener("mss:samsung-tv:apply-phone-route", onPhoneRoute as EventListener);
  }, []);
  // Le boot doit être publié AVANT le premier render de AppRoot. Un useEffect/useLayoutEffect
  // serait trop tard : le vrai App lirait alors un boot null et retomberait sur GameSelect/Auth.
  setSamsungTvNativeAppBoot(boot);
  applySharedTvDomFlags();

  React.useLayoutEffect(() => {
    setSamsungTvNativeAppBoot(boot);
    applySharedTvDomFlags();
    let uninstallResponsiveLayout: (() => void) | undefined;
    try { uninstallResponsiveLayout = installResponsiveLayout(); } catch {}
    // L’application embarquée doit utiliser les règles TV 16:9 même lorsqu’un
    // simulateur ou un navigateur de développement ne s’identifie pas Tizen.
    applySharedTvDomFlags();

    return () => {
      try { uninstallResponsiveLayout?.(); } catch {}
      setSamsungTvNativeAppBoot(null);
      delete document.documentElement.dataset.mssSamsungTvSharedApp;
      delete document.body.dataset.mssSamsungTvSharedApp;
    };
  }, [boot]);

  React.useEffect(() => {
    if (!onNavigate) return;
    const handleNavigation = (event: Event) => {
      const detail = (event as CustomEvent)?.detail || {};
      const tab = String(detail?.tab || "");
      if (!tab) return;
      setActiveTab(tab);
      onNavigate(tab, detail?.params);
    };
    window.addEventListener("mss:samsung-tv:navigation", handleNavigation as EventListener);
    return () => window.removeEventListener("mss:samsung-tv:navigation", handleNavigation as EventListener);
  }, [onNavigate]);

  return (
    <div className="mss-tv-shared-app-host">
      <RemoteFocusBridge onExit={onExit} />
      <X01TurnMirrorBridge snapshot={snapshot} enabled={activeTab === "x01_play_v3" || activeTab === "x01"} />
      <React.Suspense fallback={<div className="mss-tv-shared-app-loading">Chargement de l’interface MULTISPORTS SCORING…</div>}>
        <AppRoot />
      </React.Suspense>
      {boot.storeMode === "mirror" ? <ViewerLiveScoreHud snapshot={snapshot} tab={activeTab} /> : null}
      {relayWarning ? <div className="mss-tv-relay-warning" role="alert">{relayWarning}</div> : null}
      <div className="mss-tv-shared-app-hint">← ↑ ↓ → naviguer · OK valider · Retour : menu TV</div>
      {/* Keep TV-only layout rules last in the document. AppRoot is lazy-loaded,
          and its dynamically imported CSS otherwise overrides Samsung rules. */}
      <style id="mss-samsung-tv-viewport-v243">{tvViewportV243Css}</style>
      <style id="mss-samsung-tv-sync-v244" data-mss-tv-styles="last">{tvViewerSyncCss}</style>
    </div>
  );
}
