import React from 'react';
import {useAuthOnline} from '../../hooks/useAuthOnline';
import {listBridgePartitions,BRIDGE_UPDATED} from '../../lib/matchConnect/historyBridgeStore';
import {projectBridgePartitions} from '../../lib/matchConnect/historyReadModel';
import {historyTournamentCandidate,type BridgeTournamentTarget,type BridgeTournamentReport} from '../../lib/matchConnect/historyTournament';
import './bridgeWorkspace.css';
export default function BridgeTournamentPicker({target,profileId,disabled,onSelect}:{target:BridgeTournamentTarget;profileId:string;disabled:boolean;onSelect:(raw:string,report:BridgeTournamentReport)=>void}){
 const auth=useAuthOnline(),owner=auth.status==='signed_in'?String(auth.user?.id||''):null;
 const scope=JSON.stringify([auth.status,owner,profileId,target.matchId,target.aId,target.bId,target.bestOf,target.start,target.out,target.inMode,target.unit,target.timerMode]);
 const [data,setData]=React.useState<{scope:string;rows:NonNullable<Awaited<ReturnType<typeof historyTournamentCandidate>>>[]}|null>(null),[busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState(''),[page,setPage]=React.useState(0);
 const current=React.useRef(scope);current.current=scope;const request=React.useRef(0);
 React.useEffect(()=>{setData(null);setBusy(false);setPage(0);setNotice('');const invalidate=()=>{request.current++;setData(null);setBusy(false);};window.addEventListener(BRIDGE_UPDATED,invalidate);return()=>{request.current++;window.removeEventListener(BRIDGE_UPDATED,invalidate);};},[scope]);
 async function load(){
  const n=++request.current;setBusy(true);setNotice('');setData(null);
  try{
   if(auth.status==='checking'||(auth.status==='signed_in'&&!owner)||(!owner&&!profileId))throw Error('Compte ou profil local indisponible.');
   const projection=projectBridgePartitions(await listBridgePartitions(owner,profileId));
   const rows:NonNullable<Awaited<ReturnType<typeof historyTournamentCandidate>>>[]=[];
   for(const match of projection.matches){if(n!==request.current||current.current!==scope)return;const candidate=await historyTournamentCandidate(match,target,projection.links,projection.conflicts);if(candidate)rows.push(candidate);}
   if(n===request.current&&current.current===scope){setData({scope,rows});setPage(0);}
  }catch(e){if(n===request.current)setNotice(String((e as Error).message||e));}finally{if(n===request.current)setBusy(false);}
 }
 const rows=data?.scope===scope?data.rows:null;
 return <div className="mss-bridge-tile mss-bridge-workspace"><strong>COMPTEUR DE FLÉCHETTES · MES PARTIES</strong>
 <small>Duels X01 compatibles avec le BO, le score de départ et la sortie. Les associations existantes sont prioritaires.</small>
 <button type="button" className="mss-bridge-action" disabled={disabled||busy} onClick={()=>void load()}>{busy?'Recherche…':'Chercher dans mes parties'}</button>
 {rows&&<small>{rows.length} partie(s) compatible(s). Confirme la date et les joueurs avant validation.</small>}
 {rows?.slice(page*4,page*4+4).map(c=><button type="button" className="mss-bridge-tile" key={c.report.archiveId} disabled={disabled||busy} onClick={()=>{if(current.current===scope)onSelect(c.raw,c.report);}}><b>{c.report.players.map(p=>p.name).join(' – ')} · {c.report.score.join('–')}</b><small>{c.report.date} · {c.report.rules}</small><small>{c.linked?'Profils associés':'Correspondance exacte de noms à confirmer'} · {c.report.players.some(p=>Object.keys(p.stats).length)?'Rapport disponible':'Résultat seul'}</small></button>)}
 {!!rows&&rows.length>4&&<div className="mss-bridge-pages"><button type="button" disabled={!page} onClick={()=>setPage(page-1)}>‹</button>{page+1}/{Math.ceil(rows.length/4)}<button type="button" disabled={(page+1)*4>=rows.length} onClick={()=>setPage(page+1)}>›</button></div>}
 {notice&&<small role="status">{notice}</small>}
 </div>;
}
