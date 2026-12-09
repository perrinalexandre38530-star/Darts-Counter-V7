import { liveEndpoint } from "./liveEndpoint";
import {useLiveUi} from "./liveUiHooksP7";
import React from "react";
import type { CoveragePage, CoveragePartition } from "./dartsArchiveV254";

const labels:Record<string,string>={dartsapi:"DartsAPI",dartup:"DartUP",dartconnect:"DartConnect"};
const states={ok:"Scores reçus",empty:"Aucun score reçu",partial:"Collecte partielle",error:"Erreur de collecte"};
const modeLabels={recent:"Collecte récente",backfill:"Rattrapage",repair:"Reprise ciblée"};
const current=()=>new Date().toISOString().slice(0,7);
const countryLabel=(code:string,lang:string)=>{if(code==="unknown")return "Pays non renseigné";try{return `${String.fromCodePoint(...Array.from(code,c=>127397+c.charCodeAt(0)))} ${new Intl.DisplayNames([lang],{type:"region"}).of(code)||code}`;}catch{return code;}};
const dateLabel=(v:string|null,lang:string)=>v?new Date(v).toLocaleString(lang):"—";

export default function DartsCoverageAudit(){
  const {lang,l}=useLiveUi();
  const [period,setPeriod]=React.useState(current);
  const [page,setPage]=React.useState<CoveragePage|null>(null);
  const [parts,setParts]=React.useState<CoveragePartition[]>([]);
  const [busy,setBusy]=React.useState(false);
  const [error,setError]=React.useState("");
  const [revision,setRevision]=React.useState(0);
  const request=React.useRef<AbortController|null>(null);
  const load=React.useCallback(async(cursor:string|null=null)=>{
    request.current?.abort();const ctl=new AbortController();request.current=ctl;
    setBusy(true);setError("");
    try{
      const qs=new URLSearchParams({period});if(cursor)qs.set("cursor",cursor);
      const res=await fetch(liveEndpoint(`/api/sports-live/darts/coverage?${qs}`),{signal:ctl.signal,headers:{Accept:"application/json"}});
      const data=await res.json() as CoveragePage;
      if(!res.ok||!Array.isArray(data.partitions)||data.period!==period)throw new Error("Audit serveur indisponible.");
      if(ctl.signal.aborted)return;
      setPage(data);setParts(old=>Array.from(new Map([...(cursor?old:[]),...data.partitions].map(p=>[p.key,p])).values()));
    }catch{if(!ctl.signal.aborted)setError("Impossible de consulter les archives R2. Réessaie après actualisation.");}
    finally{if(!ctl.signal.aborted)setBusy(false);}
  },[period]);
  React.useEffect(()=>{setPage(null);setParts([]);void load();return()=>request.current?.abort();},[load,revision]);
  const totals=new Map<string,number>();const countries=new Map<string,number>();
  let count=0,unreadable=0;
  for(const p of parts){if(p.state!=="read"){unreadable++;continue;}count+=p.count;totals.set(p.source,(totals.get(p.source)||0)+p.count);for(const [code,n] of Object.entries(p.countries))countries.set(code,(countries.get(code)||0)+n);}
  const year=period.slice(0,4);
  return <section aria-label="Audit de couverture fléchettes" style={{display:"grid",gap:10}}>
    <div className="msc-db-head"><strong>COUVERTURE DES ARCHIVES</strong><small>Audit R2 · indépendant des filtres de recherche</small></div>
    <div className="msc-db-actions"><label htmlFor="mss-coverage-period">Mois</label><input id="mss-coverage-period" type="month" min="1975-01" max={current()} value={period} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value)&&e.target.value>= "1975-01"&&e.target.value<=current())setPeriod(e.target.value);}}/><button className="msc-db-reset" onClick={()=>setRevision(x=>x+1)} disabled={busy}>{l('↻ ACTUALISER')}</button></div>
    {error&&<div className="msc-db-warning" role="alert">{error}</div>}
    {busy&&<small role="status">Lecture des archives…</small>}
    {page&&!page.storage&&<div className="msc-db-warning">Stockage R2 non configuré. Aucun inventaire possible.</div>}
    {page&&<>
      <div className="msc-db-head"><strong>ÉTAT DES FLUX</strong><small>Dernières collectes planifiées / reprises</small></div>
      {page.providers.map(p=><div key={p.id} className="msc-db-result" style={{display:"grid",gridTemplateColumns:"1fr",gap:4}}><b>{labels[p.id]}</b><small>{p.configured?"Accès scores configuré (non garanti)":p.calendarOnly?"Calendrier uniquement · accès scores non configuré":"Flux scores non configuré"}</small>{p.id!=="dartsapi"&&<small>{p.historyConfigured?"Reprise historique partenaire configurée (non garantie)":"Reprise historique partenaire non configurée"}</small>}{page.runs.filter(r=>r.source===p.id).length?page.runs.filter(r=>r.source===p.id).map(r=><small key={r.mode}>{modeLabels[r.mode]} · {states[r.state]} · {r.accepted} scores acceptés (pas nécessairement nouveaux) · {dateLabel(r.updatedAt,lang)}{r.periods.length?` · ${r.periods.map(x=>`${x.period}: ${x.complete?"fin de pagination":"inachevé"}`).join(" / ")}`:""}</small>):<small>Aucune collecte P5 enregistrée.</small>}</div>)}
      {page.storage&&<>
        <div className="msc-db-head"><strong>INVENTAIRE {year}</strong><small>Partitions de scores par mois</small></div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:5}}>{Array.from({length:12},(_,i)=>`${year}-${String(i+1).padStart(2,"0")}`).map(m=>{const sources=page.months.find(x=>x.period===m)?.sources||[];return <button type="button" className={m===period?"msc-db-search":"msc-db-reset"} key={m} disabled={m>current()} aria-pressed={m===period} title={sources.map(x=>labels[x]||x).join(", ")} onClick={()=>setPeriod(m)}>{m.slice(5)}<br/>{m>current()?"À venir":sources.length?`${sources.length} source(s)`:page.indexComplete?"Absent":"Inconnu"}</button>;})}</div>
        {!page.indexComplete&&<small className="msc-db-warning">Inventaire annuel limité : les mois non listés restent indéterminés.</small>}
        <div className="msc-db-head"><strong>{period} · {count.toLocaleString(lang)} scores archivés lus</strong><small>{parts.length} partitions lues ou tentées{page.nextCursor?" · suite disponible":""}</small></div>
        {!!unreadable&&<div className="msc-db-warning">{unreadable} partition(s) illisible(s) : total incomplet.</div>}
        {!parts.length&&<small>Aucune partition trouvée dans ce mois. Cela ne prouve pas l’absence de compétitions.</small>}
        {[...totals].sort((a,b)=>b[1]-a[1]).map(([id,n])=><details key={id}><summary className="msc-db-stat"><b>{labels[id]||id}</b> · {n.toLocaleString(lang)} scores</summary>{parts.filter(p=>p.source===id&&p.state==="read").flatMap(p=>Object.entries(p.countries)).sort((a,b)=>b[1]-a[1]).map(([code,num])=><div key={code} className="msc-db-stat" style={{display:"flex",justifyContent:"space-between"}}><span>{countryLabel(code,lang)}</span><b>{num}</b></div>)}</details>)}
        {!page.nextCursor&&page.providers.filter(p=>!parts.some(x=>x.source===p.id)).map(p=><small key={p.id} className="msc-db-warning">{labels[p.id]} · aucune partition ce mois</small>)}
        {!!countries.size&&<details><summary>Répartition par pays ({countries.size})</summary>{[...countries].sort((a,b)=>b[1]-a[1]).map(([code,n])=><div className="msc-db-stat" key={code} style={{display:"flex",justifyContent:"space-between"}}><span>{countryLabel(code,lang)}</span><b>{n.toLocaleString(lang)}</b></div>)}</details>}
        {page.nextCursor&&<button className="msc-db-more" disabled={busy} onClick={()=>void load(page.nextCursor)}>LIRE LES PARTITIONS SUIVANTES</button>}
      </>}
      <small className="msc-db-warning">Les chiffres comptent les enregistrements valides V2 par source, pas les matchs mondiaux uniques. Les doublons intersources, l’ancienne archive R2 V1 et les résultats non collectés ne sont pas mesurés. Pays = lieu déclaré de la compétition. Un mois absent ou un flux configuré ne prouve ni absence de tournois ni exhaustivité.</small>
      <small className="msc-db-stat">Inventaire au {dateLabel(page.asOf,lang)} · actualisation serveur mise en cache 3 min.</small>
    </>}
  </section>;
}
