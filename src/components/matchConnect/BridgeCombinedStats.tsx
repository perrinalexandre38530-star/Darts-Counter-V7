import * as React from 'react';
import {useAuthOnline} from '../../hooks/useAuthOnline';
import {BottomNavIcon} from '../BottomNav';
import {FloatingProfileChoices} from '../ProfileFilterBar';
import {BRIDGE_UPDATED,listBridgePartitions} from '../../lib/matchConnect/historyBridgeStore';
import {projectBridgePartitions} from '../../lib/matchConnect/historyReadModel';
import {combineBridgeX01,type BridgeX01Filter} from '../../lib/matchConnect/historyCombinedStats';
import {ensureCanonicalX01IndexV2,readCanonicalX01IndexV2,resolveCanonicalX01ProfileId} from '../../lib/x01CanonicalIndexStoreV2';
import HistorySectorChart from './HistorySectorChart';
import './bridgeWorkspace.css';

/** A separate lifetime ALL-X01 display, not the native 501 DO reference/level calculation. */
export function useBridgeCombinedX01(profileId?:string|null,offlineProfileId?:string|null,filter:BridgeX01Filter={}){
 const auth=useAuthOnline(), owner=auth.status==='signed_in'?String(auth.user?.id||''):null;
 const scope=JSON.stringify([auth.status,owner,offlineProfileId||null,profileId||null]);
 const [data,setData]=React.useState<{scope:string;projection:ReturnType<typeof projectBridgePartitions>}|null>(null);
 const [revision,setRevision]=React.useState(0),[error,setError]=React.useState('');
 React.useEffect(()=>{
  let alive=true,seq=0;setError('');setData(null);
  if(!profileId||auth.status==='checking'||(auth.status==='signed_in'&&!owner))return;
  ensureCanonicalX01IndexV2('bridge-combined-stats');
  const refresh=()=>{const n=++seq;void listBridgePartitions(owner,offlineProfileId||profileId).then(parts=>{if(alive&&n===seq){setData({scope,projection:projectBridgePartitions(parts)});setError('');}}).catch(()=>{if(alive&&n===seq){setData(null);setError('Archive externe indisponible.');}});};
  const nativeRefresh=()=>setRevision(v=>v+1);refresh();
  window.addEventListener(BRIDGE_UPDATED,refresh);window.addEventListener('focus',refresh);window.addEventListener('dc-x01-canonical-index-ready',nativeRefresh);window.addEventListener('dc-x01-canonical-updated',nativeRefresh);
  return()=>{alive=false;window.removeEventListener(BRIDGE_UPDATED,refresh);window.removeEventListener('focus',refresh);window.removeEventListener('dc-x01-canonical-index-ready',nativeRefresh);window.removeEventListener('dc-x01-canonical-updated',nativeRefresh);};
 },[scope]);
 const projected=data?.scope===scope?data.projection:null;
 const result=React.useMemo(()=>{
  if(!projected||!profileId)return null;
  const byId=Object.fromEntries(Object.entries(projected.links).map(([name,id])=>[name,resolveCanonicalX01ProfileId(id)]));
  const pid=resolveCanonicalX01ProfileId(profileId);
  if(!projected.matches.some(m=>m.players.some(p=>Object.hasOwn(byId,p.name)&&byId[p.name]===pid)))return null;
  const stored=readCanonicalX01IndexV2();
  if(!stored)return {ready:false as const};
  return {ready:true as const,totals:combineBridgeX01(stored.index.matches,projected.matches,byId,pid,filter)};
 },[projected,profileId,revision,filter.range,filter.score,filter.out,filter.variant,filter.now]);
 return {result,error,scope};
}
export function BridgeCombinedStats({profileId,offlineProfileId}:{profileId?:string|null;offlineProfileId?:string|null}){
 const {result,error,scope}=useBridgeCombinedX01(profileId,offlineProfileId);
 const [opened,setOpened]=React.useState(false);
 React.useEffect(()=>setOpened(false),[scope]);
 if(!result)return error&&profileId?<small role="status">{error}</small>:null;
 const totals=result.ready?result.totals:null;
 return <><button type="button" className="mss-bridge-action" onClick={()=>setOpened(true)}><BottomNavIcon name="stats" size={19}/><span>Bilan X01 · MSS + imports{totals?' · '+totals.played+' parties':''}</span></button>
 {opened&&<FloatingProfileChoices title="BILAN X01 COMBINÉ" accent="#22dfff" onClose={()=>setOpened(false)}><div className="mss-bridge-workspace">
 <small>Toutes règles X01 · historique MSS + parties externes associées.</small>
 {!totals?<p role="status">En attente du référentiel History V4. Aucun total combiné provisoire.</p>:<>
 <div className="mss-bridge-kpis">{[['Parties',totals.played],['Victoires',totals.wins],['Victoires %',totals.winRate===null?'—':totals.winRate.toFixed(1)+'%'],['Moy. 3D',totals.avg3===null?'—':totals.avg3.toFixed(2)],['Fléchettes',totals.darts??'—'],['Max volée',totals.bestVisit??'—'],['Checkout',totals.bestCheckout??'—']].map(([label,v])=><div key={label}><strong>{v}</strong><small>{label}</small></div>)}</div>
 <small>{totals.nativeCount} MSS · {totals.externalCount} importée(s). Résultats documentés : {totals.knownResults}/{totals.played} · Moyennes : {totals.avgMatches}/{totals.played} · Fléchettes : {totals.dartsMatches}/{totals.played}.</small>
 {totals.externalAvgMatches>0&&<small>Moyenne pondérée par fléchettes ; les moyennes importées sont arrondies à la source.</small>}
 {(totals.possibleOverlap+totals.nativeAmbiguous+totals.externalAmbiguous)>0&&<small role="status">{totals.possibleOverlap} import(s) potentiellement en doublon et {totals.nativeAmbiguous+totals.externalAmbiguous} identité(s) ambiguë(s) non comptés. Les rapports restent consultables séparément.</small>}
 <HistorySectorChart hits={totals.sectorHits} coverage={totals.sectorMatches} total={totals.sectorReports}/>
 <details><summary>ⓘ Périmètre et doublons</summary><small>Les imports enrichissent ce bilan tout X01, pas le niveau officiel 501 Double Out, les classements, ni les parties natives. Les rapprochements suspects (même profil, format compatible, écart de 30 min maximum ou date manquante) sont exclus par prudence. Les impacts sont les valeurs par secteur réellement documentées ; aucun ordre de tir reconstitué.</small></details>
 </>}
 </div></FloatingProfileChoices>}</>;
}
