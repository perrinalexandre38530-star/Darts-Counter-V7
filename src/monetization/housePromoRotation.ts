import React from "react";
import { STORE_PACKS } from "./catalog";

/** House promotions only. Never calls any ad network, and never remounts an AdView. */
export const HOUSE_PROMO_ROTATION_MS = 12000;
export function housePromoPacks(sport: string) {
  return sport === "bowling"
    ? STORE_PACKS.filter(item => item.category !== "dartsets" && item.category !== "bundle" && item.category !== "bots")
    : STORE_PACKS;
}
export function useHousePromoIndex(enabled: boolean, count: number) {
  const [index, setIndex] = React.useState(0);
  React.useEffect(() => {
    if (!enabled || count <= 1) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setIndex(i => (i + 1) % count);
    }, HOUSE_PROMO_ROTATION_MS);
    return () => window.clearInterval(id);
  }, [enabled, count]);
  return index % Math.max(1, count);
}
