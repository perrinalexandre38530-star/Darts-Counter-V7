import {playerSectorHits,type HistoryMatch} from './historyBridge';
import type {BridgeLinks} from './historyProfileLinks';
import type {NormalizedX01Match,NormalizedX01Participant} from '../normalizeX01HistoryRecord';

const known=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const count=(v:unknown):v is number=>known(v)&&Number.isInteger(v);
const finished=(m:NormalizedX01Match)=>['finished','completed','done','ended'].includes(m.status);
const outMode=(m:HistoryMatch)=>m.out==='Straight Out'?'simple':m.out==='Double Out'?'double':m.out==='Master Out'?'master':'unknown';
/** The bridge records local wall time, not UTC. No fabricated time zone. */
export function bridgeDateLocal(date:string){
 const [d,m,y,h,min]=date.split(/[. :]/).map(Number);
 if(d===undefined||m===undefined||y===undefined||h===undefined||min===undefined)return NaN;
 return new Date(y,m-1,d,h,min).getTime();
}
export type BridgeX01Filter={range?:'all'|'day'|'week'|'month'|'year';score?:number|'all';out?:string;variant?:string;now?:number};
const inRange=(date:number,f:BridgeX01Filter)=>{const days=({day:1,week:7,month:30,year:365} as const)[f.range as 'day'|'week'|'month'|'year'];return !days||(Number.isFinite(date)&&date>=(f.now??Date.now())-days*86400000);};
function nativeInFilter(m:NormalizedX01Match,f:BridgeX01Filter){return inRange(m.date,f)&&(!f.score||f.score==='all'||m.startScore===f.score)&&(!f.out||f.out==='all'||m.outMode===f.out)&&(!f.variant||f.variant==='all'||m.variant===f.variant);}
function externalInFilter(m:HistoryMatch,f:BridgeX01Filter){return inRange(bridgeDateLocal(m.date),f)&&(!f.score||f.score==='all'||m.start===f.score)&&(!f.out||f.out==='all'||outMode(m)===f.out)&&(!f.variant||f.variant==='all');} // Team/duo mode not declared by the source.
type Observation={source:'native'|'external';id:string;win:boolean|null;darts:number|null;avg:number|null;best:number|null;checkout:number|null;hits:Record<string,number>};
function nativeHits(p:NormalizedX01Participant){
 const hits:Record<string,number>={};
 for(const [prefix,map] of [['S',p.bySegmentS],['D',p.bySegmentD],['T',p.bySegmentT]] as const){
  for(const [k,v] of Object.entries(map||{}))if(/^(?:[1-9]|1\d|20)$/.test(k)&&count(v))hits[prefix+k]=v;
 }
 for(const [k,v] of [['0',p.misses],['25',p.bull25],['50',p.bull50]] as const)if(count(v))hits[k]=v;
 // Sparse native maps and optical observations both retain unknown entries, not zeros.
 if(known(p.darts)&&Object.values(hits).reduce((a,b)=>a+b,0)>p.darts)return {};
 return hits;
}
/** Read-only X01 totals from canonical native records and explicitly associated bridge results.
 * An overlap is quarantined from the combined total, never silently merged/deleted.
 * Source IDs do not identify the same game across apps; a time/format heuristic is conservative.
 */
export function combineBridgeX01(native:NormalizedX01Match[],external:HistoryMatch[],links:BridgeLinks,profileId:string,filter:BridgeX01Filter={}){
 const rows:Observation[]=[],nativeCandidates:NormalizedX01Match[]=[];
 const seen=new Set<string>();let nativeAmbiguous=0,externalAmbiguous=0,possibleOverlap=0;
 // An explicitly attached external game materializes a tournament History record.
 // Keep the richer original archive once, instead of counting both copies.
 const attached=new Set(external.filter(m=>externalInFilter(m,filter)&&m.players.filter(p=>Object.hasOwn(links,p.name)&&links[p.name]===profileId).length===1).map(m=>m.id));
 for(const m of native){
  if(!finished(m)||!m.matchId||seen.has(m.matchId))continue;seen.add(m.matchId);
  const players=m.participants.filter(p=>p.canonicalProfileId===profileId);
  if(!players.length)continue;
  if(m.bridgeArchiveId&&attached.has(m.bridgeArchiveId))continue;
  nativeCandidates.push(m);
  if(!nativeInFilter(m,filter))continue;
  if(players.length!==1){nativeAmbiguous++;continue;}
  const p=players[0]!,darts=count(p.darts)?p.darts:null;
  const avg=darts&&known(p.points)?p.points*3/darts:known(p.avg3d)?p.avg3d:null;
  rows.push({source:'native',id:m.matchId,win:typeof p.win==='boolean'?p.win:null,darts,avg:avg!==null&&avg<=180?avg:null,best:known(p.bestVisit)&&p.bestVisit<=180?p.bestVisit:null,checkout:known(p.bestCheckout)&&p.bestCheckout<=180?p.bestCheckout:null,hits:nativeHits(p)});
 }
 const externalIds=new Set<string>();
 for(const m of external){
  if(externalIds.has(m.id))continue;externalIds.add(m.id);if(!externalInFilter(m,filter))continue;
  const ps=m.players.filter(p=>Object.hasOwn(links,p.name)&&links[p.name]===profileId);if(!ps.length)continue;
  if(ps.length!==1){externalAmbiguous++;continue;}
  const date=bridgeDateLocal(m.date);
  // A native start/end timestamp can differ from the source result timestamp.
  // Same linked profile and plausible same format within 30 minutes is withheld.
  const overlaps=nativeCandidates.some(n=>n.matchId===m.id||
   ((n.startScore==null||Number(n.startScore)===m.start)&&(n.outMode==='unknown'||n.outMode===outMode(m))&&
   (!Number.isFinite(n.date)||n.date<=0||!Number.isFinite(date)||Math.abs(n.date-date)<=30*60_000)));
  if(overlaps){possibleOverlap++;continue;}
  const p=ps[0]!,s=p.stats;
  rows.push({source:'external',id:m.id,win:p.sets===m.setsToWin,darts:count(s.darts)?s.darts:null,avg:known(s.avg3)&&s.avg3<=180?s.avg3:null,best:known(s.bestVisit)&&s.bestVisit<=180?s.bestVisit:null,checkout:known(s.bestCheckout)&&s.bestCheckout<=180?s.bestCheckout:null,hits:playerSectorHits(p)});
 }
 const sectorHits:Record<string,number>={},sectorMatches:Record<string,number>={},externalSectorHits:Record<string,number>={},externalSectorMatches:Record<string,number>={};
 let nativeCount=0,externalCount=0,wins=0,knownResults=0,darts=0,dartsMatches=0,weightedDarts=0,weightedAvg=0,avgMatches=0,sectorReports=0,externalSectorReports=0,externalAvgMatches=0,bestVisit:number|null=null,bestCheckout:number|null=null;
 for(const r of rows){
  if(r.source==='native')nativeCount++;else externalCount++;
  if(r.win!==null){knownResults++;if(r.win)wins++;}
  if(r.darts!==null){darts+=r.darts;dartsMatches++;if(r.darts>0&&r.avg!==null){weightedDarts+=r.darts;weightedAvg+=r.avg*r.darts;avgMatches++;if(r.source==='external')externalAvgMatches++;}}
  if(r.best!==null)bestVisit=Math.max(bestVisit??0,r.best);
  if(r.checkout!==null)bestCheckout=Math.max(bestCheckout??0,r.checkout);
  const entries=Object.entries(r.hits);if(entries.length){sectorReports++;if(r.source==='external')externalSectorReports++;}
  for(const [key,value] of entries){sectorHits[key]=(sectorHits[key]||0)+value;sectorMatches[key]=(sectorMatches[key]||0)+1;if(r.source==='external'){externalSectorHits[key]=(externalSectorHits[key]||0)+value;externalSectorMatches[key]=(externalSectorMatches[key]||0)+1;}}
 }
 return {played:rows.length,nativeCount,externalCount,wins,knownResults,winRate:knownResults?wins/knownResults*100:null,darts:dartsMatches?darts:null,dartsMatches,avg3:weightedDarts?weightedAvg/weightedDarts:null,avgMatches,externalAvgMatches,bestVisit,bestCheckout,sectorHits,sectorMatches,sectorReports,externalSectorHits,externalSectorMatches,externalSectorReports,possibleOverlap,nativeAmbiguous,externalAmbiguous};
}
