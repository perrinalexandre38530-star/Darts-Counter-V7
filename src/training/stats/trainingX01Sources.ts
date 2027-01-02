import {TrainingStore,type TrainingX01Session} from '../../lib/TrainingStore';
import {preparePerfectHistoryRead} from '../../lib/history';
import {getTrainingDetailedSessions,type TrainingDetailedSession} from './trainingStatsHub';
import {x01OverviewRows} from './trainingX01Overview';
import {isTrainingX01EvidenceRecord,knownX01Count,knownX01Number} from '../../lib/x01StatEvidence';
import {uniqueX01Rows,x01ArchiveKeys,x01ArchiveQuality} from '../../lib/x01StatsDedup';

export function mergeTrainingX01LegacyRows(profileId:string,full:readonly TrainingX01Session[],overlay:unknown):TrainingX01Session[]{
 const rows=new Map<string,TrainingX01Session>();
 for(const r of Array.isArray(overlay)?overlay:[])if(r?.profileId===profileId&&typeof r.id==='string'&&r.id)rows.set(r.id,r);
 for(const r of full)if(r.profileId===profileId&&r.id)rows.set(r.id,{...rows.get(r.id),...r});
 return [...rows.values()];
}
function localSources(profileId:string){
 let raw:unknown=[];try{raw=JSON.parse(localStorage.getItem('dc_training_x01_stats_v1')||'[]');}catch{}
 return {details:getTrainingDetailedSessions({modeId:'training_x01',participantId:profileId}),legacy:mergeTrainingX01LegacyRows(profileId,TrainingStore.getX01SessionsForProfile(profileId),raw)};
}
export function readLocalTrainingX01Rows(profileId:string){
 const {details,legacy}=localSources(profileId);return x01OverviewRows(profileId,details,legacy);
}
function owns(record:any,profileId:string){
 if(!isTrainingX01EvidenceRecord(record))return false;
 if(record?.status&&!['finished','completed','done','ended'].includes(String(record.status).toLowerCase()))return false;
 const players=record?.players?.length?record.players:record?.payload?.players??record?.summary?.players;
 return Array.isArray(players)&&players.length===1&&!players[0]?.isBot&&!players[0]?.botLevel&&String(players[0]?.profileId??players[0]?.id??'')===profileId;
}
/** History records can restore a Training session, but cannot create a profile association by name. */
export function trainingX01HistoryDetail(record:any,profileId:string):TrainingDetailedSession|null{
 if(!owns(record,profileId))return null;
 const p=record.payload??{},s=record.summary??p.summary??{},stat=p.stats??{};
 const row=(Array.isArray(s.perPlayer)?s.perPlayer:[]).find((r:any)=>String(r.profileId??r.playerId??'')===profileId)??{};
 const id=String(record.id??record.matchId??''),date=Number(record.updatedAt??stat.date??record.createdAt);
 const darts=knownX01Count(row.darts,s.darts,stat.darts);
 const success=row.success??s.success??stat.success??(record.winnerId===profileId?true:undefined);
 if(!id||!Number.isFinite(date)||date<=0||!darts||typeof success!=='boolean')return null;
 const points=knownX01Number(row.points,s.points,stat.points);
 const cfg=p.config??record.game??record.config??{};
 const get=(...v:unknown[])=>knownX01Number(...v)??undefined;
 const metrics={avg3:get(row.avg3,s.avg3ByPlayer?.[profileId],stat.avg3D),bestVisit:get(row.bestVisit,s.bestVisit,stat.bestVisit),bestCheckout:get(row.bestCheckout,s.bestCheckout,stat.checkout),checkoutScoreSemantics:row.checkoutScoreSemantics??s.checkoutScoreSemantics??stat.checkoutScoreSemantics,checkoutAttemptSemantics:row.checkoutAttemptSemantics??s.checkoutAttemptSemantics??stat.checkoutAttemptSemantics,checkoutAttempts:get(row.coAttempts,s.coAttempts,stat.coAttempts),checkoutSuccess:get(row.coSuccess,s.coSuccess,stat.coSuccess)};
 const visits=p.visitHistory??record.visitHistory??p.visits??record.visits;
 // Unknown numerical values stay absent; zero is meaningful in the projection.
 return {id,modeId:'training_x01',participantId:profileId,participantType:'player',startedAt:date,endedAt:date,durationMs:0,darts,points:points??NaN,hits:get(row.totalHits,row.hitsTotal)??NaN,misses:get(row.miss,stat.miss)??NaN,accuracyPct:NaN,success,config:{...cfg,startScore:cfg.startScore??stat.startScore,outMode:cfg.outMode??stat.outMode},metrics,visitHistory:Array.isArray(visits)?visits:undefined};
}
export async function readTrainingX01Rows(profileId:string){
 const {details,legacy}=localSources(profileId);
 try{
  const prepared=await preparePerfectHistoryRead();
  const candidates=uniqueX01Rows(prepared.rows.filter(r=>owns(r,profileId)),x01ArchiveKeys,r=>x01ArchiveQuality(r)+Number(!!(r as any).visitHistory?.length||!!(r as any).payload?.visitHistory?.length)*4);
  const local=new Map(details.map(r=>[r.id,r]));
  const knownIds=new Set([...local.keys(),...legacy.map(r=>r.id)]);
  for(let i=0;i<candidates.length;i+=12){
   const batch=await Promise.all(candidates.slice(i,i+12).map(async r=>{const stableId=[r.id,(r as any).matchId,(r as any).payload?.matchId].find(id=>typeof id==='string'&&knownIds.has(id))??r.id;
    const current=local.get(stableId);if(current?.visitHistory?.length)return null;
    let restored:TrainingDetailedSession|null;try{restored=trainingX01HistoryDetail(await prepared.get(r.id)??r,profileId);}catch{restored=trainingX01HistoryDetail(r,profileId);}
    return restored?{...restored,id:stableId}:null;}));
   for(const r of batch)if(r&&(!local.has(r.id)||r.visitHistory?.length))local.set(r.id,r);
  }
  return x01OverviewRows(profileId,[...local.values()],legacy);
 }catch{return x01OverviewRows(profileId,details,legacy);}
}
