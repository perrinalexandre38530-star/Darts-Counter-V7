import {auditBridgeAccount} from './historyAccountAudit';
import {projectBridgePartitions,type BridgePartition} from './historyReadModel';
import {makeBridgeArchive,parseBridgeArchive} from './historyArchiveTransfer';
import {bridgeProfileStats,type BridgeProfile} from './historyProfileLinks';
import {playerSectorHits} from './historyBridge';
import {scanMetrics} from './historyScanReceipt';

type DriverStatus={scanActiveMs?:number;scanRuns?:number;scanTimingComplete?:boolean;scanMode?:string;scanLimit?:number;scanScrolls?:number;rewindSteps?:number;revision?:string;patch?:string;enabled?:boolean;running?:boolean;pending?:boolean;resumable?:boolean;otherSession?:boolean;historyCount?:number;count?:number;knownSkipped?:number;targetCount?:number;targetRemaining?:number;failureCount?:number;sectorCount?:number};
const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:null;
const flag=(v:unknown)=>typeof v==='boolean'?v:null;
const revision=(v:unknown)=>typeof v==='string'&&/^H[0-9]{1,3}(?:\.[0-9]{1,3})?$/.test(v)?v:null;
export function summarizeHistoryDriver(status:DriverStatus|null,installed:boolean|null,supported:boolean){
 return {supported,installed:flag(installed),statusAvailable:status!==null,revision:revision(status?.revision),patch:revision(status?.patch),enabled:flag(status?.enabled),running:flag(status?.running),pending:flag(status?.pending),resumable:flag(status?.resumable),otherSession:flag(status?.otherSession),summaries:count(status?.historyCount),reports:count(status?.count),skipped:count(status?.knownSkipped),targets:count(status?.targetCount),remaining:count(status?.targetRemaining),failures:count(status?.failureCount),sectors:count(status?.sectorCount),scan:scanMetrics(status)};
}
/** An explicit local audit only. Match identities are retained in memory for baseline comparison,
 * and deliberately omitted from the downloadable report (IDs contain player names). */
export function captureHistoryValidation(parts:BridgePartition[],scope:string,profiles:BridgeProfile[],profileId:string,driver:ReturnType<typeof summarizeHistoryDriver>,at=Date.now()){
 let invalid=0,invalidLinks=0;const clean:BridgePartition[]=parts.map(part=>{
  const matches=part.matches.flatMap(m=>{try{return parseBridgeArchive(makeBridgeArchive([m])).matches;}catch{invalid++;return [];}});
  const links=Object.fromEntries(Object.entries(part.links).filter(([name,id])=>{if(typeof id==='string'&&id&&id.length<=200&&name&&name.length<=120)return true;invalidLinks++;return false;}));
  return {...part,matches,links};
 });
 const projected=projectBridgePartitions(clean),audit=auditBridgeAccount(clean,[],new Set(profiles.map(p=>p.id)));
 const profile=profiles.some(p=>p.id===profileId)?bridgeProfileStats(projected.matches,projected.links,profileId):null;
 const summary={at,driver,archive:{partitions:audit.partitions,activeCopies:parts.find(p=>p.scope===scope)?.matches.length??0,unique:audit.unique,copies:audit.copies,duplicates:audit.duplicates,invalid,invalidLinks,statsComplete:audit.statsComplete,impactsComplete:audit.impactsComplete,withAnyImpacts:projected.matches.filter(m=>m.players.some(p=>Object.keys(playerSectorHits(p)).length>0)).length,linked:audit.linked,unlinked:audit.unlinked,localConflicts:audit.localConflicts},profile:{available:profile!==null,played:profile?.played??null,wins:profile?.wins??null,avgMatches:profile?.avgMatches??null,sectorReports:profile?.sectorReports??null,identityConflicts:profile?.identityConflicts??null}};
 return {summary,ids:projected.matches.map(m=>m.id)};
}
export type HistoryValidation=ReturnType<typeof captureHistoryValidation>;
export function compareHistoryValidation(before:HistoryValidation,after:HistoryValidation){
 const a=new Set(before.ids),b=new Set(after.ids);
 return {elapsedSeconds:Math.max(0,Math.round((after.summary.at-before.summary.at)/1000)),newMatches:[...b].filter(id=>!a.has(id)).length,missingMatches:[...a].filter(id=>!b.has(id)).length,duplicateDelta:after.summary.archive.duplicates-before.summary.archive.duplicates,statsCompleteDelta:after.summary.archive.statsComplete-before.summary.archive.statsComplete,impactsCompleteDelta:after.summary.archive.impactsComplete-before.summary.archive.impactsComplete};
}
export function historyValidationReport(current:HistoryValidation,baseline:HistoryValidation|null){
 return {schema:'mss.history.validation.v1',revision:'H13',current:current.summary,baseline:baseline?.summary??null,comparison:baseline?compareHistoryValidation(baseline,current):null};
}
