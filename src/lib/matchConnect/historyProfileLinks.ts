import type {HistoryMatch} from './historyBridge';
export type BridgeProfile = {id:string;name:string};
export type BridgeLinks = Record<string,string>;
const norm=(s:string)=>s.normalize('NFC').trim().toLocaleLowerCase('fr');
/** Only propose exact, unique names. An explicit confirmation is always required. */
export function suggestBridgeProfile(name:string,profiles:BridgeProfile[]):string|undefined {
 const candidates=profiles.filter(p=>norm(p.name)===norm(name));
 return candidates.length===1?candidates[0]!.id:undefined;
}
export function bridgeNames(matches:HistoryMatch[]):string[]{return [...new Set(matches.flatMap(m=>m.players.map(p=>p.name)))].sort((a,b)=>a.localeCompare(b,'fr'));}
/** Aggregates only imported results. Never creates native History V4 matches or guessed throws. */
export function bridgeProfileStats(matches:HistoryMatch[],links:BridgeLinks,profileId:string){
 let played=0,wins=0,reportedDarts=0,weightedDarts=0,weightedSum=0,avgMatches=0,knownLegMatches=0,legsPlayed=0,legsWon=0,bestVisit:number|null=null,bestCheckout:number|null=null,identityConflicts=0;
 const sectorHits:Record<string,number>={},sectorMatches:Record<string,number>={};let sectorReports=0;
 const seen=new Set<string>();
 for(const m of matches){if(seen.has(m.id))continue;seen.add(m.id);const ps=m.players.filter(p=>Object.hasOwn(links,p.name)&&links[p.name]===profileId);if(ps.length>1){identityConflicts++;continue;}const p=ps[0];if(!p)continue;
 played++;if(p.sets===m.setsToWin)wins++;
 const entries=Object.entries(p.stats).filter(([k,v])=>/^hits:(?:0|25|50|[SDT](?:[1-9]|1\d|20))$/.test(k)&&Number.isInteger(v)&&v>=0).map(([k,v])=>[k.slice(5),v] as const);const impacts=Number.isFinite(p.stats.darts)&&entries.reduce((n,[,v])=>n+v,0)>p.stats.darts!?[]:entries;if(impacts.length)sectorReports++;for(const [k,v] of impacts){sectorHits[k]=(sectorHits[k]||0)+v;sectorMatches[k]=(sectorMatches[k]||0)+1;}
 const s=p.stats,d=s.darts,a=s.avg3;if(typeof d==='number'&&Number.isFinite(d)&&d>0){reportedDarts+=d;if(typeof a==='number'&&Number.isFinite(a)&&a>=0&&a<=180){weightedDarts+=d;weightedSum+=a*d;avgMatches++;}}
 const lp=s.legsPlayed,lw=s.legsWon;if(typeof lp==='number'&&typeof lw==='number'&&Number.isInteger(lp)&&Number.isInteger(lw)&&lp>0&&lw>=0&&lw<=lp){knownLegMatches++;legsPlayed+=lp;legsWon+=lw;}
 if(typeof s.bestVisit==='number'&&Number.isFinite(s.bestVisit)&&s.bestVisit>=0&&s.bestVisit<=180)bestVisit=Math.max(bestVisit??0,s.bestVisit);
 if(typeof s.bestCheckout==='number'&&Number.isFinite(s.bestCheckout)&&s.bestCheckout>0&&s.bestCheckout<=180)bestCheckout=Math.max(bestCheckout??0,s.bestCheckout);
 }
 return {played,wins,reportedDarts,avg3:weightedDarts?weightedSum/weightedDarts:null,avgMatches,weightedDarts,knownLegMatches,legsPlayed,legsWon,bestVisit,bestCheckout,identityConflicts,sectorHits,sectorMatches,sectorReports};
}
