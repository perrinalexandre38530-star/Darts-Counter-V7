/** MSS Bridge History H1. Text snapshots from the explicitly selected Android app. */
export const HISTORY_PACKAGE='com.gamelikeapps.dartsAssistant';
export type TextGroup=string[];
export type HistoryPlayer={name:string;sets:number;currentLegs:number;remaining:number;stats:Record<string,number>};
export type HistoryMatch={id:string;date:string;rules:string;start:number;out:string;setsToWin:number;legsToWin:number;players:HistoryPlayer[];detail:boolean;detailDate?:string};
export type HistoryBundle={schema:'mss.history.bridge.v1';package:string;history:TextGroup[];details:{card?:TextGroup;pages:TextGroup[][]}[]};
const DATE=/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}$/;
function validDate(s:string){if(!DATE.test(s))return false;const [d,m,y,h,min]=s.split(/[. :]/).map(Number) as [number,number,number,number,number];const date=new Date(Date.UTC(y,m-1,d,h,min));return y>=2000&&date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d&&date.getUTCHours()===h&&date.getUTCMinutes()===min;}

const RULE=/^X01 \((\d+), (Straight Out|Double Out|Master Out), First to (\d+) Set[s]? (\d+) Leg[s]?\)$/;
const int=(s:string|undefined,max=100000)=>s!=null&&/^\d+$/.test(s)&&Number(s)<=max?Number(s):null;
const nkey=(s:string)=>s.normalize('NFC').trim().toLowerCase();
const number=(s:string,max:number)=>{if(!/^\d+(?:[,.]\d+)?%?$/.test(s))return null;const v=Number(s.replace(',','.').replace('%',''));return Number.isFinite(v)&&v<=max?v:null;};
export function parseHistoryCard(g:TextGroup):HistoryMatch|null{
 if(!validDate(g[0]||'')||g[1]!=='FINISHED')return null;
 const rules=g[2]||'',m=RULE.exec(rules);if(!m)return null;
 const start=int(m[1],1501),setsToWin=int(m[3],99),legsToWin=int(m[4],99);
 if(!start||!setsToWin||!legsToWin||g.length<17||((g.length-3)%7)!==0)return null;
 const players:HistoryPlayer[]=[];
 for(let i=3;i<g.length;i+=7){const name=g[i+1]||'',sets=int(g[i+3],99),legs=int(g[i+5],99),remaining=int(g[i+6],start);
  if(g[i]!==`${players.length+1}.`||!name||name.length>120||g[i+2]!=='Sets:'||g[i+4]!=='Legs:'||sets===null||legs===null||remaining===null)return null;
  players.push({name,sets,currentLegs:legs,remaining,stats:{}});
 }
 // H1 only fully visible completed duels; don't interpret reset legs as total legs.
 if(players.length!==2||nkey(players[0]!.name)===nkey(players[1]!.name)||players.filter(p=>p.sets===setsToWin).length!==1||players.some(p=>p.sets>setsToWin))return null;
 const date=g[0]!;const id='da-history:'+JSON.stringify([date,rules,players.map(p=>[p.name,p.sets,p.currentLegs,p.remaining])]);
 return {id,date,rules,start,out:m[2]!,setsToWin,legsToWin,players,detail:false};
}
export const historyCardGroup=(m:HistoryMatch):TextGroup=>[m.date,'FINISHED',m.rules,...m.players.flatMap((p,i)=>[`${i+1}.`,p.name,'Sets:',String(p.sets),'Legs:',String(p.currentLegs),String(p.remaining)])];
const signature=(m:HistoryMatch)=>JSON.stringify([m.rules,m.players.map(p=>[p.name,p.sets,p.currentLegs,p.remaining])]);
const columns:Record<string,[string,number,boolean]>={
 'Legs':['legsPlayed',9999,true],'Legs Won':['legsWon',9999,true],'Legs Win %':['legsWinPct',100,false],
 'Flèches':['darts',100000,true],'Double %':['doubleHitPct',100,false],'Triple %':['tripleHitPct',100,false],
 'Moyenne ∅':['avg3',180,false],'Première-9 ∅':['first9',180,false],'Points Max':['bestVisit',180,true],
 '60+':['visits60',100000,true],'100+':['visits100',100000,true],'140+':['visits140',100000,true],'180':['visits180',100000,true],
 'Checkout %':['checkoutPct',100,false],'Max Checkout':['bestCheckout',180,true],'Min Darts':['fastestLeg',500,true],'Checkout Max':['bestCheckout',180,true],'Best Checkout':['bestCheckout',180,true], 'Best Leg':['fastestLeg',500,true]
};
function table(g:TextGroup,m:HistoryMatch,conflicts:Set<string>){
 if(g[0]!=='Joueurs')return;
 const at=g.indexOf('1.');if(at<2)return;
 const headers=g.slice(1,at),width=headers.length+2;if((g.length-at)%width!==0)return;
 for(let i=at;i<g.length;i+=width){const p=m.players.find(p=>nkey(p.name)===nkey(g[i+1]||''));if(!p||!/^\d+\.$/.test(g[i]||''))return;}
 if((g.length-at)/width!==m.players.length)return;
 const names=new Set<string>();for(let i=at;i<g.length;i+=width)names.add(nkey(g[i+1]!));if(names.size!==m.players.length)return;
 for(let i=at;i<g.length;i+=width){const p=m.players.find(p=>nkey(p.name)===nkey(g[i+1]!))!;
  headers.forEach((h,j)=>{const c=columns[h];if(!c)return;const raw=g[i+2+j]||'';if(raw.includes('%')!==h.includes('%'))return;const v=number(raw,c[1]);if(v===null||(c[2]&&!Number.isInteger(v)))return;const key=p.name+'\0'+c[0];if(conflicts.has(key))return;if(p.stats[c[0]]!==undefined&&p.stats[c[0]]!==v){delete p.stats[c[0]];conflicts.add(key);}else p.stats[c[0]]=v;});
 }
}
export function parseHistoryBundle(bundle:HistoryBundle){
 if(bundle.schema!=='mss.history.bridge.v1'||bundle.package!==HISTORY_PACKAGE||!Array.isArray(bundle.history)||!Array.isArray(bundle.details))throw Error('Format MSS Bridge History invalide.');
 const validGroup=(g:unknown):g is TextGroup=>Array.isArray(g)&&g.length<=200&&g.every(v=>typeof v==='string'&&v.length<=1000);
 if(bundle.history.length>15000||bundle.details.length>100||!bundle.history.every(validGroup)||!bundle.details.every(d=>d&&(!d.card||validGroup(d.card))&&Array.isArray(d.pages)&&d.pages.length<=20&&d.pages.every(p=>Array.isArray(p)&&p.length<=5000&&p.every(validGroup))))throw Error('Lot trop volumineux ou structure invalide.');
 const matches=new Map<string,HistoryMatch>(),warnings:string[]=[];const conflictByMatch=new Map<string,Set<string>>();let ignored=0;
 for(const g of bundle.history){const m=parseHistoryCard(g);if(m){matches.set(m.id,m);}else if(DATE.test(g[0]||''))ignored++;}
 for(const d of bundle.details){const header=d.pages.flat().map(parseHistoryCard).find(Boolean);if(!header){warnings.push('Détail sans en-tête complet : ignoré.');continue;}
  const selected=d.card?parseHistoryCard(d.card):null;if(d.card&&!selected){warnings.push('Carte sélectionnée invalide : détail ignoré.');continue;}
  const candidates=selected?[matches.get(selected.id)].filter((m):m is HistoryMatch=>!!m&&signature(m)===signature(header)):[...matches.values()].filter(m=>signature(m)===signature(header));
  if(candidates.length!==1){warnings.push('Détail non associé de façon unique : '+header.players.map(p=>p.name).join(' / '));continue;}
  const m=candidates[0]!;const groups=d.pages.flat();if(!groups.some(g=>g.includes('Statistiques'))||!groups.some(g=>g[0]==='Joueurs')){warnings.push('Écran de statistiques incomplet ou non reconnu.');continue;}const conflicts=conflictByMatch.get(m.id)||new Set<string>();conflictByMatch.set(m.id,conflicts);
  for(const g of groups)table(g,m,conflicts);m.detail=m.players.some(p=>Object.keys(p.stats).length>0);if(m.detail)m.detailDate=header.date;
  if(conflicts.size)warnings.push('Statistiques contradictoires écartées : '+m.date);
 }
 return {matches:[...matches.values()],ignored,warnings};
}
/** Only read the expected app's node text; never store the full system tree. */
export function groupsFromXml(raw:string):TextGroup[]{
 if(raw.length>4_000_000||/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('XML trop volumineux ou invalide.');
 const doc=new DOMParser().parseFromString(raw,'application/xml');if(doc.querySelector('parsererror')||doc.documentElement.tagName!=='hierarchy')throw Error('XML Android invalide.');
 const nodes=Array.from(doc.querySelectorAll('node'));if(nodes[0]?.getAttribute('package')!==HISTORY_PACKAGE)throw Error('Ce fichier ne provient pas de Compteur de fléchettes.');
 return nodes.filter(n=>n.getAttribute('package')===HISTORY_PACKAGE).map(n=>Array.from(n.children).filter(c=>c.getAttribute('package')===HISTORY_PACKAGE).map(c=>(c.getAttribute('text')||'').trim()).filter(Boolean)).filter(g=>g.length>0);
}
export function bundleFromXml(history:string,details:string[]):HistoryBundle{const groups=groupsFromXml(history);if(!groups.some(g=>g.includes('Tous les jeux'))||!groups.some(g=>parseHistoryCard(g)))throw Error('Le premier fichier doit montrer Tous les jeux, pas le détail.');return {schema:'mss.history.bridge.v1',package:HISTORY_PACKAGE,history:groups,details:details.map(raw=>({pages:[groupsFromXml(raw)]}))};}
/** Existing portable MSS format, only for known complete leg totals. Extra reported stats are retained in a separate field. */
export async function portableHistory(m:HistoryMatch){
 const scores=m.players.map(p=>p.stats.legsWon??(m.setsToWin===1&&m.legsToWin===1?p.sets:null));
 if(m.setsToWin!==1||scores.some(s=>s===null)||scores[0]===scores[1]||scores.some(s=>Number(s)>99)||Math.max(...scores.map(Number))!==m.legsToWin||scores.findIndex(s=>s===m.legsToWin)!==m.players.findIndex(p=>p.sets===m.setsToWin))throw Error('Total de legs inconnu : export tournoi indisponible.');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(m.id));const externalMatchId='da-history-'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 return {schema:'mss.match.v1',sport:'darts',mode:'x01',status:'finished',scoreUnit:'legs',provider:'darts_assistant',externalMatchId,playedAtLocal:m.date,sourceRules:m.rules,players:m.players.map((p,i)=>({name:p.name,score:scores[i],reportedStats:p.stats,remaining:p.remaining})),source:'android-accessibility',verified:false};
}

/** All supported report columns are present for both players, not merely a readable detail. */
export function historyReportComplete(m:HistoryMatch){
 const keys=['legsPlayed','legsWon','legsWinPct','darts','doubleHitPct','tripleHitPct','avg3','first9','bestVisit','visits60','visits100','visits140','visits180','checkoutPct','bestCheckout','fastestLeg'];
 return m.detail&&m.players.length===2&&m.players.every(p=>keys.every(k=>Number.isFinite(p.stats[k])));
}
