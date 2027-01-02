// =============================================================
// src/components/home/ArcadeTicker.tsx
// Bandeau "arcade" (Home) — version robuste
// ✅ Affiche STRICTEMENT props.items (ordre respecté)
// ✅ Supporte activeIndex contrôlé depuis Home
// ✅ Auto-rotation + swipe + dots
// ✅ FIX: stop "guirlande de Noël" (backgroundRepeat: no-repeat)
// ✅ FIX: preload + fallback si image HS
// =============================================================

import * as React from "react";
import {HomeInfoAction, HomeNavigation} from "./HomeInfoAction";
import {CompactHomeCard} from "./CompactHomeCard";
import type {HomeAction} from "./homeActions";

export type ArcadeTickerItem = {
  id: string;
  title: string;
  text: string;
  detail?: string;
  /** Structured real values; never inferred from translated prose. */
  metrics?: readonly { label: string; value: string | number }[];
  metricTitle?: string;
  metricNote?: string;
  keepMetricDetail?: boolean;
  backgroundImage?: string;
  accentColor?: string;
  monetizedAd?: boolean;
  action?: HomeAction;
};

type Props = {
  items: ArcadeTickerItem[];
  profileId?: string | null;
  intervalMs?: number;

  // contrôlé (optionnel)
  activeIndex?: number;

  // callbacks (optionnels)
  onIndexChange?: (index: number) => void;
  onActiveIndexChange?: (index: number) => void;
};

const SWIPE_THRESHOLD = 25;

export default function ArcadeTicker({
  items,
  profileId,
  intervalMs = 7000,
  activeIndex,
  onIndexChange,
  onActiveIndexChange,
}: Props) {
  const homeNav=React.useContext(HomeNavigation);
  const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];
  const len = safeItems.length;

  const isControlled = typeof activeIndex === "number";

  const [internalIndex, setInternalIndex] = React.useState(0);
  const index = isControlled ? (activeIndex as number) : internalIndex;

  // clamp index si liste change
  React.useEffect(() => {
    if (!len) {
      if (!isControlled) setInternalIndex(0);
      return;
    }
    const clamped = Math.min(Math.max(index, 0), len - 1);
    if (clamped !== index) {
      if (!isControlled) setInternalIndex(clamped);
      onIndexChange?.(clamped);
      onActiveIndexChange?.(clamped);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [len]);

  const setIndexSafe = React.useCallback(
    (next: number) => {
      if (!len) return;
      const clamped = Math.min(Math.max(next, 0), len - 1);

      if (!isControlled) setInternalIndex(clamped);
      onIndexChange?.(clamped);
      onActiveIndexChange?.(clamped);
    },
    [len, isControlled, onIndexChange, onActiveIndexChange]
  );

  // Keep the clock independent of parent renders and callback identities.
  const rotationRef = React.useRef({ index, setIndexSafe });
  React.useLayoutEffect(() => {
    rotationRef.current = { index, setIndexSafe };
  }, [index, setIndexSafe]);

  React.useEffect(() => {
    if (typeof window === "undefined" || len < 2) return;
    if (!intervalMs || intervalMs <= 0) return;
    const id = window.setInterval(() => {
      const latest = rotationRef.current;
      latest.setIndexSafe((latest.index + 1) % len);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [len, intervalMs]);

  const current = len ? safeItems[Math.min(index, len - 1)] : null;

  const accent = current?.accentColor ?? "#F6C256";
  const bg = (current?.backgroundImage ?? "").trim();

  // ------------------------------------------------------------
  // ✅ FIX: preload + fallback si l'image ne charge pas
  // ------------------------------------------------------------
  const [bgOk, setBgOk] = React.useState(true);

  React.useEffect(() => {
    if (!bg) {
      setBgOk(false);
      return;
    }

    let cancelled = false;
    setBgOk(true);

    const img = new Image();
    img.onload = () => {
      if (!cancelled) setBgOk(true);
    };
    img.onerror = () => {
      if (!cancelled) setBgOk(false);
    };
    img.src = bg;

    return () => {
      cancelled = true;
    };
  }, [bg]);

  // swipe
  const [touchStartX, setTouchStartX] = React.useState<number | null>(null);

  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const x = e.touches?.[0]?.clientX;
    if (x != null) setTouchStartX(x);
  };

  const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX == null || !len) return;
    const x = e.changedTouches?.[0]?.clientX ?? touchStartX;
    const dx = x - touchStartX;

    if (Math.abs(dx) < SWIPE_THRESHOLD) {
      setTouchStartX(null);
      return;
    }

    if (dx < 0) setIndexSafe((index + 1) % len);
    else setIndexSafe((index - 1 + len) % len);

    setTouchStartX(null);
  };

  if (!current) return null;
  if(homeNav?.compact){
    const item=current.monetizedAd ? safeItems.find(item=>!item.monetizedAd) : current;
    if(!item)return null;
    return <CompactHomeCard id={item.id} title={item.metricTitle || item.title} text={[item.text,item.detail].filter(Boolean).join(" · ")} rows={item.metrics?.filter(row => row.value !== "" && (typeof row.value !== "number" || Number.isFinite(row.value))).map(metric=>({...metric}))} profileId={profileId} image={item.backgroundImage} destination={item.action}/>;
  }

  const premiumEvent = !!homeNav && !current.monetizedAd; // compact returned above; includes TV and tablets
  const metrics = current.metrics?.filter(row => row.value !== "" && (typeof row.value !== "number" || Number.isFinite(row.value))) ?? [];

  const tickerCard = (
    <div className={`arcade-ticker${homeNav?" mss-p9-ticker":""}${homeNav && !current.monetizedAd?" mss-p15-event-card":""}${premiumEvent?" mss-p16-event-card mss-p20-decor-card":""}`}
      style={{
        marginTop: current.monetizedAd ? 0 : 12,
        borderRadius: 22,
        overflow: "hidden",
        position: "relative",
        border: "1px solid rgba(255,255,255,0.12)",
        boxShadow: "0 18px 42px rgba(0,0,0,0.85)",
        backgroundColor: "#05060C",

        // ✅ FIX GUÊRLANDE: no-repeat + cover
        backgroundImage: !premiumEvent && bg && bgOk ? `url("${bg}")` : undefined,
        "--p20-art": bg && bgOk ? `url("${bg}")` : "none",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",

        // petit plus perf/visuel
        willChange: "background-image, transform",
      } as React.CSSProperties}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* overlay */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(135deg, rgba(0,0,0,0.92), rgba(0,0,0,0.55))",
          pointerEvents: "none",
        }}
      />

      <div className={homeNav && !current.monetizedAd ? "mss-home-footer-body" : undefined}
        style={{
          position: "relative",
          padding: "12px 12px 10px",
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        {/* Header */}
        <div className="arcade-ticker-header"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            justifyContent: "space-between",
          }}
        >
          <div className="mss-p15-event-heading" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="mss-p15-event-dot"
              style={{
                width: 10,
                height: 10,
                borderRadius: 999,
                background: accent,
                boxShadow: `0 0 10px ${accent}CC`,
              }}
            />
            <div className="mss-p15-title"
              style={{
                fontSize: 12,
                fontWeight: 900,
                letterSpacing: 1.0,
                textTransform: "uppercase",
                color: accent,
                textShadow: `0 0 10px ${accent}55`,
              }}
            >
              {premiumEvent && metrics.length > 0 && current.metricTitle ? current.metricTitle : <>{current.title}</>}
            </div>
          </div>

          {/* Dots */}
          <div className="arcade-ticker-dots" style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {safeItems.map((it, i) => {
              const active = i === Math.min(index, len - 1);
              return (
                <button
                  key={it.id || i}
                  type="button"
                  onClick={() => setIndexSafe(i)}
                  aria-label={it.title || `ticker-${i}`}
                  aria-current={active?"true":undefined}
                  style={{
                    width: active ? 18 : 8,
                    height: 8,
                    borderRadius: 999,
                    border: "none",
                    cursor: "pointer",
                    background: active ? accent : "rgba(255,255,255,0.28)",
                    boxShadow: active ? `0 0 10px ${accent}88` : "none",
                    transition: "all 180ms ease",
                    padding: 0,
                    opacity: active ? 1 : 0.75,
                  }}
                />
              );
            })}
          </div>
        </div>

        {premiumEvent ? (
          <div className="mss-p16-event-content">
            {metrics.length ? <>
              <div className="mss-p16-event-kpis" style={{gridTemplateColumns:`repeat(${Math.min(metrics.length, 3)}, minmax(0, 1fr))`}}>
                {metrics.map((metric, i) => <div key={i} className="mss-p16-event-kpi">
                  <span>{metric.label}</span>
                  <span className="mss-p16-event-value">{metric.value}</span>
                </div>)}
              </div>
              {(current.metricNote || (current.keepMetricDetail && current.detail)) && <div className="mss-p16-event-note">{current.metricNote || current.detail}</div>}
            </> : <div className="mss-p16-event-message">
              <div>{current.text}</div>
              {current.detail && <div className="mss-p16-event-detail">{current.detail}</div>}
            </div>}
          </div>
        ) : <>
        {/* Text */}
        <div className="mss-p15-copy"
          style={{
            fontSize: 12,
            lineHeight: 1.35,
            color: "rgba(255,255,255,0.9)",
          }}
        >
          {current.text}
        </div>

        {/* Detail line (optional) */}
        {current.detail ? (
          <div className="mss-p15-copy mss-p15-detail"
            style={{
              marginTop: 2,
              fontSize: 11,
              fontWeight: 800,
              color: "rgba(255,255,255,0.82)",
              opacity: 0.95,
            }}
          >
            {current.detail}
          </div>
        ) : null}

        </>}

        {homeNav && !current.monetizedAd && <HomeInfoAction id={current.id} destination={current.action} profileId={profileId} image={bg}/>}
        {/* little accent bar */}
        {!premiumEvent && <div
          style={{
            height: 2,
            borderRadius: 999,
            background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
            boxShadow: `0 0 10px ${accent}55`,
            marginTop: 4,
          }}
        />}
      </div>
    </div>
  );

  // Les deux seuls emplacements AdMob HOME sont home-top et home-player.
  // Les cartes marquées monetizedAd restent des promotions internes dans le
  // carrousel et ne créent jamais une troisième bannière réelle.
  return tickerCard;
}
