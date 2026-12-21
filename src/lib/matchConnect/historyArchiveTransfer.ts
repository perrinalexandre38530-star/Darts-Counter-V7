import {parseHistoryCard,isSectorStat,mergeHistoryStats,type HistoryMatch,type TextGroup} from './historyBridge';
import type {BridgeLinks} from './historyProfileLinks';
const ranges:Record<string,[number,boolean]>={legsPlayed:[9999,true],legsWon:[9999,true],legsWinPct:[100,false],darts:[100000,true],doubleHitPct:[100,false],tripleHitPct:[100,false],avg3:[180,false],first9:[180,false],bestVisit:[180,true],visits60:[100000,true],visits100:[100000,true],visits140:[100000,true],visits180:[100000,true],checkoutPct:[100,false],bestCheckout:[180,true],fastestLeg:[500,true]};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export const makeBridgeArchive=(matches:HistoryMatch[],links:BridgeLinks={})=>({schema:'mss.history.local-archive.v1',matches,links});
/** Validate exported aggregates and recompute identity, never accept a guessed native match. */
export function parseBridgeArchive(value:unknown){
 if(!object(value)||value.schema!=='mss.history.local-archive.v1'||!Array.isArray(value.matches)||value.matches.length>15000)throw Error('Archive Bridge invalide (15 000 parties maximum).');
 const matches:HistoryMatch[]=[];const ids=new Set<string>();
 for(const row of value.matches){
  if(!object(row)||typeof row.date!=='string'||typeof row.rules!=='string'||!Array.isArray(row.players)||(row.players.length<2||row.players.length>10))throw Error('Partie invalide dans l’archive.');
  const group:TextGroup=[row.date,'FINISHED',row.rules];
  for(const [i,p] of row.players.entries()){if(!object(p)||typeof p.name!=='string'||typeof p.sets!=='number'||typeof p.currentLegs!=='number'||typeof p.remaining!=='number'||!object(p.stats))throw Error('Joueur invalide dans l’archive.');group.push(`${i+1}.`,p.name,'Sets:',String(p.sets),'Legs:',String(p.currentLegs),String(p.remaining));}
  const match=parseHistoryCard(group);if(!match||row.id!==match.id||ids.has(match.id)||row.start!==match.start||row.out!==match.out||row.setsToWin!==match.setsToWin||row.legsToWin!==match.legsToWin)throw Error('Identité de partie invalide ou dupliquée.');ids.add(match.id);
  for(const [i,p] of row.players.entries()){const stats:Record<string,number>={};for(const [k,v] of Object.entries(p.stats)){const rule=isSectorStat(k)?[100000,true] as const:ranges[k];if((!Object.hasOwn(ranges,k)&&!isSectorStat(k))||!rule||typeof v!=='number'||!Number.isFinite(v)||v<0||v>rule[0]||(rule[1]&&!Number.isInteger(v)))throw Error('Statistique invalide dans l’archive : '+k);stats[k]=v;}match.players[i]!.stats=stats;}
  match.detail=match.players.some(p=>Object.keys(p.stats).length>0);
  if(match.detail&&typeof row.detailDate==='string'){const alternate=parseHistoryCard([row.detailDate,...group.slice(1)]);if(!alternate)throw Error('Date du rapport invalide.');match.detailDate=row.detailDate;}
  matches.push(match);
 }
 const names=new Set(matches.flatMap(m=>m.players.map(p=>p.name)));const links:BridgeLinks={};
 if(object(value.links))for(const [name,id] of Object.entries(value.links)){if(names.has(name)&&typeof id==='string'&&id.length>0&&id.length<=200)Object.defineProperty(links,name,{value:id,enumerable:true,writable:true,configurable:true});}
 return {matches,links};
}
export function hasBridgeEnrichment(incoming:HistoryMatch,prior?:HistoryMatch){return !prior||incoming.players.some((p,i)=>prior.players[i]?.name===p.name&&Object.keys(mergeHistoryStats(prior.players[i]!.stats,p.stats).stats).length>Object.keys(prior.players[i]!.stats).length);}
/** Restore only exact profile IDs, never overwrite an existing association. */
export function mergePortableBridgeLinks(current:BridgeLinks,incoming:BridgeLinks,validIds:Set<string>){return Object.fromEntries([...Object.entries(current),...Object.entries(incoming).filter(([name,id])=>!Object.hasOwn(current,name)&&validIds.has(id))]);}
