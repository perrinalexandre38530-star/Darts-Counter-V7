import {portableHistory,type HistoryMatch} from './historyBridge';
import {parseBridgeArchive,makeBridgeArchive} from './historyArchiveTransfer';
import {parseMatchConnectJSON,externalMatchAlreadyUsed,type MatchConnectSource} from './normalize';
import {getX01StartScore,getX01OutMode,getX01InMode} from '../x01StatsContext';
import type {ReconcileTarget} from './reconcile';
import type {BridgeLinks} from './historyProfileLinks';

export type BridgeTournamentReport={archiveId:string;date:string;rules:string;start:number;out:'simple'|'double'|'master';score:[number,number];playerIds:[string,string];players:[{name:string;stats:Record<string,number>},{name:string;stats:Record<string,number>}]};
export type BridgeTournamentTarget=ReconcileTarget&{start:number|null;out:string;inMode:string;unit:string;timerMode:string};
export function bridgeTournamentRules(rules:any,round:{unit:string;finishMode:string;timerMode:string}){
 return {start:getX01StartScore(rules),out:round.finishMode==='inherit'?getX01OutMode(rules):round.finishMode,inMode:getX01InMode(rules),unit:round.unit,timerMode:round.timerMode};
}
const nameKey=(s:string)=>s.normalize('NFC').trim().toLocaleLowerCase('fr').replace(/\s+/g,' ');
const out=(s:string)=>s==='Straight Out'?'simple':s==='Double Out'?'double':s==='Master Out'?'master':'unknown';
export function assertBridgeTournamentReport(report:BridgeTournamentReport,target:BridgeTournamentTarget){
 if(target.unit!=='legs'||!Number.isInteger(target.bestOf)||target.bestOf<1||target.bestOf%2!==1||target.start!==report.start||target.out!==report.out||target.inMode!=='simple'||target.timerMode==='custom')throw Error('Règles incompatibles ou non documentées (X01 en legs, entrée simple, départ et sortie identiques, sans chrono).');
 if(report.playerIds[0]!==target.aId||report.playerIds[1]!==target.bId||Math.max(...report.score)!==Math.ceil(target.bestOf/2))throw Error('Adversaires ou BO incompatibles.');
}
export async function historyTournamentCandidate(match:HistoryMatch,target:BridgeTournamentTarget,links:BridgeLinks,conflicts:readonly string[]){
 try{
  const m=parseBridgeArchive(makeBridgeArchive([match])).matches[0]!;
  if(!target.aId||!target.bId||target.aId===target.bId||[target.aId,target.bId].some(id=>id==='__TBD__'||id==='__BYE__')||m.players.length!==2||m.players.some(p=>conflicts.includes(p.name)))return null;
  const resolve=(id:string,name:string)=>m.players.map((p,i)=>({p,i})).filter(({p})=>Object.hasOwn(links,p.name)?links[p.name]===id:nameKey(p.name)===nameKey(name));
  const a=resolve(target.aId,target.a.name),b=resolve(target.bId,target.b.name);if(a.length!==1||b.length!==1||a[0]!.i===b[0]!.i)return null;
  const payload=await portableHistory(m);
  const pa=payload.players[a[0]!.i]!,pb=payload.players[b[0]!.i]!;
  const score:[number,number]=[Number(pa.score),Number(pb.score)];
  if(score.some(n=>!Number.isSafeInteger(n)||n<0)||score[0]===score[1]||Math.max(...score)!==m.legsToWin)return null;
  if(m.players.some(p=>p.stats.legsPlayed!=null&&p.stats.legsPlayed!==score[0]+score[1]))return null;
  if(out(m.out)==='unknown')return null;
  const report:BridgeTournamentReport={archiveId:m.id,date:m.date,rules:m.rules,start:m.start,out:out(m.out) as BridgeTournamentReport['out'],score,playerIds:[target.aId,target.bId],players:[{name:pa.name,stats:pa.reportedStats},{name:pb.name,stats:pb.reportedStats}]};
  assertBridgeTournamentReport(report,target);
  // Only after explicit linkage/name validation, normalize names into the fixture's order.
  // Never invent external account IDs, darts or individual visits.
  const raw=JSON.stringify({...payload,players:[{name:target.a.name,score:score[0]},{name:target.b.name,score:score[1]}]});
  const draft=parseMatchConnectJSON(raw,{a:target.a,b:target.b});
  if(externalMatchAlreadyUsed(target.matches,target.matchId,draft.source))return null;
  return {raw,report,linked:m.players.every(p=>Object.hasOwn(links,p.name)),source:draft.source};
 }catch{return null;}
}
export function attachBridgeReport(source:MatchConnectSource,report:BridgeTournamentReport){
 return {...source,method:'bridge-archive' as const,bridgeReport:report};
}
