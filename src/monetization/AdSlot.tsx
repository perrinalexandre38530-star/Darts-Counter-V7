import React from "react";
import { WebAdSenseBanner } from "./WebAdSenseBanner";
import {
  canRequestBannerAds,
  getVerifiedAdFreeState,
  loadMonetizationPrefs,
  subscribeMonetizationPrefs,
  subscribeVerifiedEntitlements,
} from "./prefs";
import { STORE_PACKS } from "./catalog";
import type { AdPlacement, MonetizationPrefs } from "./types";
import { removeNativeBanner } from "./nativeAdMob";
import { isCapacitorNativeRuntime } from "../lib/nativePlatform";
import { useSport } from "../contexts/SportContext";
import { useLang } from "../contexts/LangContext";
import { monetizationUiText } from "../i18n/monetizationUiLiteralRegistry";
import {
  hideInlineGoogleAd,
  showInlineGoogleAd,
  updateInlineGoogleAd,
  type InlineAdRect,
} from "./inlineAdMob";

export function resolveBannerPlacementForRoute(tab: string, params?: any): AdPlacement | null {
  const route = String(tab || "");

  if (route === "home") return "home";
  if (route === "messages") return "messages";
  if (route === "profiles") return "profiles";
  if (route === "games") return "games";
  if (route === "tournaments" || route === "tournament_list" || route === "tournament_view") return "competitions";
  if (route === "online" || route === "friends") return "online";
  if (route === "stats") return "stats";
  if (route === "settings") return "settings";
  if (route === "cast_host" || route === "viewer_host" || route === "cast_room") return "screens";
  if (route === "statsDetail") return "history";
  if (route === "statsHub" && String(params?.tab || "").toLowerCase() === "history") return "history";
  if (route === "statsHub") return "stats";

  return null;
}

type InlineCardProps = {
  placement: AdPlacement;
  prefs: MonetizationPrefs;
  packIndex: number;
  compact?: boolean;
};

const PLACEMENT_FR: Record<AdPlacement, string> = {
  home: "Accueil",
  home_secondary: "Accueil",
  messages: "Messages",
  profiles: "Profils",
  games: "Jeux",
  competitions: "Compétitions",
  online: "Online",
  stats: "Stats",
  settings: "Réglages",
  screens: "Écrans",
  history: "Historique",
};

function InlineCard({ placement, prefs, packIndex, compact = false }: InlineCardProps) {
  const { lang } = useLang();
  const { sport } = useSport();
  const packs = sport === "bowling" ? STORE_PACKS.filter(item => item.category !== "dartsets" && item.category !== "bundle" && item.category !== "bots") : STORE_PACKS;
  const pack = packs[packIndex % Math.max(1, packs.length)];
  const isPreview = prefs.testMode;
  const M = React.useCallback((fr: string) => monetizationUiText(lang, fr), [lang]);
  // Les traductions et les appels JS externes ne doivent jamais faire planter le rendu.
  const placementFallback = PLACEMENT_FR[placement] || placement || "Jeux";
  const translatedPlacement = M(placementFallback);
  const placementLabel = typeof translatedPlacement === "string" && translatedPlacement.trim()
    ? translatedPlacement : placementFallback;
  const packTitle = pack?.title ? M(pack.title) : "MULTISPORTS SCORING";
  const packSubtitle = pack?.subtitle ? M(pack.subtitle) : M("Nouveautés, contenus et partenaires.");

  if (!prefs.houseAdsEnabled && !isPreview) return null;

  return (
    <aside
      aria-label={M("Espace promotionnel intégré")}
      data-dc-ad-placement={placement}
      style={{
        width: "100%",
        minHeight: compact ? 58 : 68,
        borderRadius: 16,
        border: "1px solid rgba(255,255,255,.15)",
        background:
          "linear-gradient(135deg,rgba(7,12,24,.98),rgba(17,24,39,.98) 55%,rgba(4,8,16,.98))",
        boxShadow: "0 12px 28px rgba(0,0,0,.38)",
        overflow: "hidden",
        color: "#fff",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: compact ? "7px 10px" : "9px 11px",
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 9, opacity: 0.62, letterSpacing: 1.05, fontWeight: 900 }}>
            {isPreview ? M("PUBLICITÉ · APERÇU INTÉGRÉ") : "MULTISPORTS SCORING"} · {placementLabel.toUpperCase()}
          </div>
          <div
            style={{
              marginTop: 2,
              fontSize: 12,
              fontWeight: 950,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {packTitle}
          </div>
          <div
            style={{
              marginTop: 1,
              fontSize: 10,
              opacity: 0.72,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {packSubtitle}
          </div>
        </div>
        <div
          style={{
            flexShrink: 0,
            borderRadius: 999,
            padding: "6px 8px",
            fontSize: 9,
            fontWeight: 950,
            border: "1px solid rgba(255,194,60,.48)",
            color: "#ffd15a",
          }}
        >
          {isPreview ? "TEST" : M("BIENTÔT")}
        </div>
      </div>
    </aside>
  );
}

function measureInlineRect(node: HTMLElement): InlineAdRect {
  const rect = node.getBoundingClientRect();
  const viewportHeight = Math.max(0, window.innerHeight || document.documentElement.clientHeight || 0);
  const viewportWidth = Math.max(0, window.innerWidth || document.documentElement.clientWidth || 0);
  // P11 Home uses a reserved LEFT rail, not a bottom bar. The slot is
  // already inside the safe-area-aware grid; the old 82px exclusion made
  // the bottom inline banner permanently unmeasurable in this layout.
  const bottomNavSafeArea = node.closest(".mss-home-p11-harmony") ? 0 : 82;
  const usableBottom = Math.max(0, viewportHeight - bottomNavSafeArea);

  // Ne pas exiger que le DIV soit contenu au pixel près dans le viewport :
  // Android/WebView peut ajouter 1 à quelques pixels d'inset, de scrollbar ou
  // d'arrondi. On mesure plutôt la partie réellement visible et on la borne.
  const clippedLeft = Math.max(0, rect.left);
  const clippedTop = Math.max(0, rect.top);
  const clippedRight = Math.min(viewportWidth, rect.right);
  const clippedBottom = Math.min(usableBottom, rect.bottom);
  const visibleWidth = Math.max(0, clippedRight - clippedLeft);
  const visibleHeight = Math.max(0, clippedBottom - clippedTop);

  const visible =
    viewportWidth > 0 &&
    usableBottom > 0 &&
    visibleWidth >= 280 &&
    visibleHeight >= 45;

  return {
    left: clippedLeft,
    top: clippedTop,
    width: Math.max(300, visible ? visibleWidth : Math.min(viewportWidth || rect.width, rect.width)),
    height: Math.max(50, Math.min(100, visible ? visibleHeight : rect.height)),
    visible,
  };
}

type PaidInlineSurfaceProps = {
  slotKey: string;
  placement: AdPlacement;
  active?: boolean;
  children?: React.ReactNode;
  style?: React.CSSProperties;
  minHeight?: number;
};

/**
 * Surface réellement monétisable sous Android.
 * Le DIV réserve sa place dans le layout React ; le plugin Android superpose
 * une AdView Google exactement sur ce rectangle et la déplace avec le scroll.
 * Sur le web/PWA, le contenu enfant reste visible comme fallback/house promo.
 */
export function PaidInlineSurface({
  slotKey,
  placement,
  active = true,
  children,
  style,
  minHeight = 58,
}: PaidInlineSurfaceProps) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const shownRef = React.useRef(false);
  const requestRef = React.useRef(false);
  const native = isCapacitorNativeRuntime();
  const [prefs, setPrefs] = React.useState<MonetizationPrefs>(() => loadMonetizationPrefs());
  const [adFreeActive, setAdFreeActive] = React.useState(() => getVerifiedAdFreeState().active);
  const [awenaPanelOpen, setAwenaPanelOpen] = React.useState(() =>
    typeof document !== "undefined" && document.documentElement.dataset.awenaPanelOpen === "1"
  );

  React.useEffect(() => subscribeMonetizationPrefs(setPrefs), []);
  React.useEffect(() => subscribeVerifiedEntitlements(() => setAdFreeActive(getVerifiedAdFreeState().active)), []);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const sync = (event: Event) => {
      const custom = event as CustomEvent<{ open?: boolean }>;
      const next = typeof custom.detail?.open === "boolean"
        ? custom.detail.open
        : document.documentElement.dataset.awenaPanelOpen === "1";
      setAwenaPanelOpen(next);
    };
    window.addEventListener("dc:awena-panel-visibility", sync as EventListener);
    return () => window.removeEventListener("dc:awena-panel-visibility", sync as EventListener);
  }, []);

  const paidEligible = active && canRequestBannerAds(prefs) && !adFreeActive && !awenaPanelOpen;

  React.useEffect(() => {
    if (!native || !paidEligible) {
      shownRef.current = false;
      requestRef.current = false;
      void hideInlineGoogleAd(slotKey);
      return;
    }

    const node = ref.current;
    if (!node) return;
    let raf = 0;
    let retryTimer = 0;
    let retryDelayMs = 60000;
    let destroyed = false;

    const clearRetry = () => {
      if (retryTimer) window.clearTimeout(retryTimer);
      retryTimer = 0;
    };

    const scheduleRetry = () => {
      if (destroyed || shownRef.current || retryTimer) return;
      retryTimer = window.setTimeout(() => {
        retryTimer = 0;
        schedule();
      }, retryDelayMs);
      retryDelayMs = Math.min(300000, Math.round(retryDelayMs * 1.8));
    };

    const sync = () => {
      if (destroyed) return;
      const rect = measureInlineRect(node);
      if (document.hidden) {
        if (shownRef.current) void updateInlineGoogleAd(slotKey, { ...rect, visible: false });
        return;
      }
      if (!rect.visible) {
        if (shownRef.current) void updateInlineGoogleAd(slotKey, rect);
        // Le scroll/IntersectionObserver relancera la mesure dès que le slot
        // entre réellement dans le viewport. Inutile de marteler AdMob hors écran.
        return;
      }

      if (!shownRef.current && !requestRef.current && !retryTimer) {
        requestRef.current = true;
        clearRetry();
        void showInlineGoogleAd(slotKey, placement, rect)
          .then((shown) => {
            if (destroyed) return;
            shownRef.current = shown;
            if (shown) {
              retryDelayMs = 60000;
              clearRetry();

              // IMPORTANT : le rectangle utilisé au début du chargement peut déjà
              // être périmé quand Google renvoie onAdLoaded. C'est notamment le
              // cas des pages dont le header est une image (Jeux, Compétitions,
              // Stats) : le ticker charge après le premier layout et pousse le
              // slot publicitaire vers le bas. On remesure donc AU MOMENT où la
              // bannière devient réellement visible et on la recale immédiatement.
              const latestRect = measureInlineRect(node);
              void updateInlineGoogleAd(slotKey, latestRect);
            } else {
              scheduleRetry();
            }
          })
          .catch(() => {
            if (destroyed) return;
            shownRef.current = false;
            scheduleRetry();
          })
          .finally(() => {
            if (!destroyed) requestRef.current = false;
          });
        return;
      }

      if (shownRef.current) void updateInlineGoogleAd(slotKey, rect);
    };

    const schedule = () => {
      if (destroyed) return;
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(sync);
    };

    const onVisibilityChange = () => {
      schedule();
    };
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    const intersectionObserver = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(schedule, { threshold: [0, 0.25, 0.75, 1] })
      : null;

    // Le slot lui-même garde souvent la même hauteur alors qu'un ticker/image
    // placé AVANT lui vient de se charger et déplace tout le contenu. Observer
    // aussi son parent permet de détecter ce type de reflow.
    resizeObserver?.observe(node);
    if (node.parentElement) resizeObserver?.observe(node.parentElement);
    intersectionObserver?.observe(node);

    // Les événements load des images ne bouillonnent pas normalement. En phase
    // de capture, on les reçoit quand même et on recalcule la position du slot.
    // C'est le correctif principal pour les headers-tickers de Games /
    // Competitions / Stats.
    const onCapturedResourceLoad = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLImageElement || target instanceof HTMLVideoElement) schedule();
    };

    // Quelques checkpoints courts absorbent aussi les polices, transitions ou
    // layouts asynchrones qui peuvent décaler le slot sans resize direct.
    const settleTimers = [120, 350, 800, 1600, 3000].map((delay) =>
      window.setTimeout(schedule, delay)
    );

    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);
    window.addEventListener("pageshow", schedule);
    window.addEventListener("focus", schedule);
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("scroll", schedule, true);
    document.addEventListener("load", onCapturedResourceLoad, true);
    schedule();

    return () => {
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      clearRetry();
      settleTimers.forEach((timer) => window.clearTimeout(timer));
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
      window.removeEventListener("pageshow", schedule);
      window.removeEventListener("focus", schedule);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("scroll", schedule, true);
      document.removeEventListener("load", onCapturedResourceLoad, true);
      shownRef.current = false;
      requestRef.current = false;
      void hideInlineGoogleAd(slotKey);
    };
  }, [native, paidEligible, placement, slotKey]);

  return (
    <div
      ref={ref}
      data-dc-paid-inline-ad={slotKey}
      data-dc-paid-inline-placement={placement}
      style={{
        minHeight,
        width: "100%",
        boxSizing: "border-box",
        position: "relative",
        overflow: "hidden",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

type InlineAdBannerProps = {
  placement: AdPlacement;
  slotKey?: string;
  offset?: number;
  compact?: boolean;
  style?: React.CSSProperties;
};

export function InlineAdBanner({
  placement,
  slotKey,
  offset = 0,
  compact = false,
  style,
}: InlineAdBannerProps) {
  const [prefs, setPrefs] = React.useState<MonetizationPrefs>(() => loadMonetizationPrefs());
  const [packIndex, setPackIndex] = React.useState(0);
  const [adFreeActive, setAdFreeActive] = React.useState(() => getVerifiedAdFreeState().active);

  React.useEffect(() => subscribeMonetizationPrefs(setPrefs), []);
  React.useEffect(() => subscribeVerifiedEntitlements(() => setAdFreeActive(getVerifiedAdFreeState().active)), []);

  // Le vieux banner ancré du plugin communautaire reste interdit : seules les
  // nouvelles AdView inline du plugin InlineAdMob sont autorisées.
  React.useEffect(() => {
    void removeNativeBanner();
  }, [placement]);

  React.useEffect(() => {
    if (!prefs.houseAdsEnabled || STORE_PACKS.length <= 1) return;
    const id = window.setInterval(
      () => setPackIndex((v) => (v + 1) % STORE_PACKS.length),
      12000
    );
    return () => window.clearInterval(id);
  }, [prefs.houseAdsEnabled]);

  const eligible = canRequestBannerAds(prefs) && !adFreeActive;
  if (!eligible) return null;

  const stableSlotKey = slotKey || `menu-${placement}`;

  return (
    <PaidInlineSurface
      slotKey={stableSlotKey}
      placement={placement}
      active={eligible}
      minHeight={compact ? 58 : 68}
      style={{
        width: "100%",
        position: "relative",
        zIndex: 1,
        ...style,
      }}
    >
      {stableSlotKey === "page-stats-under-header" && !isCapacitorNativeRuntime() ? (
        <WebAdSenseBanner fallback={<InlineCard placement={placement} prefs={prefs} packIndex={packIndex + offset} compact={compact} />} />
      ) : <InlineCard placement={placement} prefs={prefs} packIndex={packIndex + offset} compact={compact} />}
    </PaidInlineSurface>
  );
}

type PageAdBannerProps = {
  placement: AdPlacement;
  slotKey: string;
  style?: React.CSSProperties;
};

/**
 * Bannière des pages principales. Elle doit être rendue explicitement juste
 * après le header de la page afin de rester dans le flux et de ne jamais
 * remonter au-dessus du titre.
 */
export function PageAdBanner({ placement, slotKey, style }: PageAdBannerProps) {
  // Défense à l'exécution : aucun emplacement incomplet ne doit provoquer un
  // crash React, même si un futur appel échappe au contrôle TypeScript.
  if (!placement || !slotKey) return null;
  return (
    <InlineAdBanner
      placement={placement}
      slotKey={slotKey}
      compact
      style={{
        width: "100%",
        margin: "0 0 14px",
        ...style,
      }}
    />
  );
}

export default function AdSlot({ placement }: { placement: AdPlacement | null }) {
  if (!placement || placement === "home") return null;

  return (
    <InlineAdBanner
      placement={placement}
      slotKey={`bottomnav-${placement}`}
      compact
      style={{
        width: "min(520px, calc(100% - 18px))",
        margin: "10px auto 12px",
      }}
    />
  );
}
