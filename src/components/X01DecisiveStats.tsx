import React from "react";
import type { FinishCounts, FinishStreak, X01FinishPressureV1 } from "../lib/x01FinishPressure";

type Props = { pressure?: X01FinishPressureV1; lang?: string; scope?: string; compact?: boolean; onDetails?: () => void };
const accent = "var(--dc-accent, var(--accent, #f6c256))";
const count = (c:FinishCounts) => `${c.successes} / ${c.attempts}${c.unknown || c.unobservedVisits ? "+" : ""}`;
const rate = (c:FinishCounts) => c.rate == null ? "—" : `${c.rate.toFixed(1)} %`;
const best = (s?:FinishStreak) => s ? `${s.best}${s.uncertain ? "+" : ""}` : "—";

export default function X01DecisiveStats({pressure,lang="fr",scope,compact=false,onDetails}:Props) {
  const fr=lang.toLowerCase().startsWith("fr");
  const t=(a:string,b:string)=>fr?a:b;
  const rows=pressure?.complete?pressure.rows:[];
  const cell:React.CSSProperties={padding:"7px 5px",borderBottom:"1px solid #ffffff17",textAlign:"center",fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap"};
  const groups=[{team:true,title:t("Équipes","Teams")},{team:false,title:t("Joueurs","Players")}];
  return <section aria-label={t("Fléchettes décisives","Decisive darts")} style={{margin:"8px 0",padding:10,border:`1px solid color-mix(in srgb,${accent} 40%,transparent)`,borderRadius:13,background:"rgba(12,18,26,.76)",minWidth:0,color:"#eef2f8"}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
      <strong style={{color:accent}}>{t("FLÉCHETTES DÉCISIVES","DECISIVE DARTS")}{scope? ` · ${scope}`:""}</strong>
      {onDetails&&<button type="button" onClick={onDetails} style={{padding:"5px 9px",color:accent,border:"1px solid currentColor",background:"transparent",borderRadius:8,fontWeight:700}}>{t("Toutes les stats PRO","All PRO stats")}</button>}
    </div>
    {!rows.length ? <p style={{fontSize:12,margin:"9px 0 0"}}>{t("Données détaillées non conservées ou replay incomplet. Les autres statistiques restent disponibles.","Detailed data not retained or incomplete replay. Other statistics remain available.")}</p> :
    <>
      {groups.map(g=>{const items=rows.filter(r=>r.id.startsWith("team:")===g.team);if(!items.length)return null;
        return <div key={g.title} style={{marginTop:8,overflowX:"auto",maxWidth:"100%"}}>
          <div style={{fontSize:11,color:accent,fontWeight:800}}>{g.title} · {t("réussies / tentées · %","hits / attempts · %")}</div>
          <table style={{width:"100%",fontSize:12,borderCollapse:"collapse"}}>
            <thead><tr><th style={{...cell,textAlign:"left"}}>{t("Participant","Participant")}</th>{["Leg","Set","Match"].map(k=><th key={k} style={cell}>{k}</th>)}<th style={cell}>{t("Série legs","Leg streak")}</th><th style={cell}>{t("Série doubles","Double streak")}</th></tr></thead>
            <tbody>{items.map(r=><tr key={r.id}><th scope="row" style={{...cell,textAlign:"left",whiteSpace:"normal",minWidth:67}}>{r.name}</th>{(["leg","set","match"] as const).map(k=><td key={k} style={cell}><b>{count(r.level[k])}</b><div style={{fontSize:10,opacity:.8}}>{rate(r.level[k])}</div></td>)}<td style={cell}>{best(r.streaks?.legs)}</td><td style={cell}>{best(r.streaks?.doubles.leg)}</td></tr>)}</tbody>
          </table>
          {!compact&&items.map(r=><div key={r.id} style={{marginTop:8,padding:8,borderRadius:8,background:"#ffffff09"}}>
            <b style={{color:accent}}>{r.name}</b>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(136px,1fr))",gap:8,marginTop:6,fontSize:12}}>
              {(["leg","set","match"] as const).map(k=><div key={k}>{k.toUpperCase()} · {t("inconnues","unknown")}: <b>{r.level[k].unknown}</b><br/>{t("Volées non observées","Unobserved visits")}: <b>{r.level[k].unobservedVisits}</b><br/>{t("Doubles réussis / tentés","Double hits / attempts")}: <b>{r.doubleFinishes?.[k]?count(r.doubleFinishes![k])+" · "+rate(r.doubleFinishes![k]):"—"}</b>{k!=="leg"&&<><br/>{t("Série doubles","Double streak")}: <b>{best(r.streaks?.doubles[k])}</b></>}</div>)}
              <div>{t("Sous pression","Under pressure")}: <b>{count(r.pressure)} · {rate(r.pressure)}</b></div>
              <div>{t("Adversaire sur finish","Opponent on checkout")}: <b>{count(r.againstCheckout)} · {rate(r.againstCheckout)}</b></div>
              <div>{t("Première fléchette","First dart")}: <b>{count(r.firstDart)} · {rate(r.firstDart)}</b></div>
              <div>{t("Finish en 1 / 2 / 3 fl.","Checkout in 1 / 2 / 3 darts")}: <b>{r.finishLengths.join(" / ")}</b></div>
              <div>{t("BUST avec finish possible","Bust on checkout")}: <b>{r.checkoutBusts}</b></div>
              <div>{t("Max finish sous pression","Best pressure checkout")}: <b>{r.maxPressureCheckout??"—"}</b></div>
              <div>{t("Série legs actuelle","Current leg streak")}: <b>{r.streaks?.legs ? `${r.streaks.legs.current}${r.streaks.legs.uncertain?"+":""}` : "—"}</b></div>
              <div>{t("Série doubles actuelle","Current double streak")}: <b>{r.streaks?.doubles.leg ? `${r.streaks.doubles.leg.current}${r.streaks.doubles.leg.uncertain?"+":""}` : "—"}</b></div>
            </div>
          </div>)}
        </div>;
      })}
      <p style={{fontSize:10,opacity:.78,margin:"8px 0 0"}}>{t("Leg, set et match se recouvrent. + = minimum confirmé ; — = indisponible. Séries = meilleures séries ; en équipes, série individuelle de legs attribuée au finisseur.","Leg, set and match overlap. + = confirmed minimum; — = unavailable. Streaks = best streaks; individual team-mode leg streaks credit the finisher.")}</p>
    </>}
  </section>;
}
