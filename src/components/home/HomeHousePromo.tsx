import React from "react";
import { useLang } from "../../contexts/LangContext";
import { housePromoPacks, useHousePromoIndex } from "../../monetization/housePromoRotation";
import { useSport } from "../../contexts/SportContext";
import { getVerifiedAdFreeState, loadMonetizationPrefs, subscribeMonetizationPrefs, subscribeVerifiedEntitlements } from "../../monetization/prefs";
import { monetizationUiText } from "../../i18n/monetizationUiLiteralRegistry";

/** The two existing HOME house-promotion banners, never a paid ad request. */
export default function HomeHousePromo({offset}: {offset:number}) {
  const { t, lang } = useLang();
  const { sport } = useSport();
  const [prefs,setPrefs] = React.useState(loadMonetizationPrefs);
  const [adFree,setAdFree] = React.useState(()=>getVerifiedAdFreeState().active);
  React.useEffect(()=>subscribeMonetizationPrefs(setPrefs),[]);
  React.useEffect(()=>subscribeVerifiedEntitlements(()=>setAdFree(getVerifiedAdFreeState().active)),[]);
  const packs = housePromoPacks(sport);
  const index = useHousePromoIndex(prefs.houseAdsEnabled && !adFree, packs.length);
  const pack = packs.length ? packs[(index+offset)%packs.length] : null;
  if (!prefs.houseAdsEnabled || adFree || !pack) return null;
  return <aside className={`msc-home-right-house-promo${offset===5?" msc-home-right-house-promo--top":""}`} aria-label={t("home.promo.internal","Promotion MULTISPORTS SCORING")}>
    <div className="msc-home-right-house-promo__content">
      <div className="msc-home-right-house-promo__eyebrow">MULTISPORTS SCORING · {t("home.promo.label","PUB")}</div>
      <div className="msc-home-right-house-promo__title">{monetizationUiText(lang,pack.title)}</div>
      <div className="msc-home-right-house-promo__subtitle">{monetizationUiText(lang,pack.subtitle)}</div>
    </div>
    <span className="msc-home-right-house-promo__tag">{t("home.promo.soon","BIENTÔT")}</span>
  </aside>;
}
