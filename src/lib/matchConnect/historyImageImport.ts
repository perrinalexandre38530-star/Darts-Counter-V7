import {parseHistoryCard,type HistoryMatch} from './historyBridge';
import {makeBridgeArchive,parseBridgeArchive} from './historyArchiveTransfer';

export type OcrLine={text:string;left:number;top:number;right:number;bottom:number};
export type PlayerDraft={name:string;sets:string;legs:string;remaining:string;stats:Record<string,string>};
export type MatchDraft={sourceRules?:string;date:string;start:string;out:string;setsToWin:string;legsToWin:string;players:PlayerDraft[]};
export const REPORT_FIELDS=[
 ['legsPlayed','Legs joués'],['legsWon','Legs gagnés'],['legsWinPct','% legs gagnés'],['darts','Flèches'],['doubleHitPct','Double %'],['tripleHitPct','Triple %'],['avg3','Moyenne 3 flèches'],['first9','Premières 9'],['bestVisit','Points max'],['visits60','60+'],['visits100','100+'],['visits140','140+'],['visits180','180'],['checkoutPct','Checkout %'],['bestCheckout','Max checkout'],['fastestLeg','Min darts']
] as const;
export const emptyPlayer=():PlayerDraft=>({name:'',sets:'',legs:'',remaining:'',stats:{}});
export const emptyMatchDraft=():MatchDraft=>({date:'',start:'301',out:'Straight Out',setsToWin:'1',legsToWin:'1',players:[emptyPlayer(),emptyPlayer()]});
export function draftFromMatch(m:HistoryMatch):MatchDraft{
 return {sourceRules:m.rules,date:m.date,start:String(m.start),out:m.out,setsToWin:String(m.setsToWin),legsToWin:String(m.legsToWin),players:m.players.map(p=>({name:p.name,sets:String(p.sets),legs:String(p.currentLegs),remaining:String(p.remaining),stats:Object.fromEntries(Object.entries(p.stats).map(([k,v])=>[k,String(v)]))}))};
}
const decimal=(raw:string)=>{const s=raw.trim().replace(/\s*%$/,'').replace(',','.');if(!/^\d+(?:\.\d+)?$/.test(s))throw Error('Statistique non numérique : '+raw);return Number(s);};
export function buildImageHistoryMatch(d:MatchDraft):HistoryMatch{
 const rawDate=d.date.trim().replace(/\//g,'.').replace('T',' ');
 const g=[rawDate,'FINISHED',`X01 (${d.start.trim()}, ${d.out}, First to ${d.setsToWin.trim()} Set ${d.legsToWin.trim()} Leg)`,...d.players.flatMap((p,i)=>[`${i+1}.`,p.name.trim(),'Sets:',p.sets.trim(),'Legs:',p.legs.trim(),p.remaining.trim()])];
 // Preserve the source's plural conventions, used in its original identity.
 g[2]=g[2].replace(/(\d+) Set /,(_,n)=>n+' Set'+(n==='1'?'':'s')+' ').replace(/(\d+) Leg\)/,(_,n)=>n+' Leg'+(n==='1'?'':'s')+')');
 const original=d.sourceRules&&rulePattern.exec(d.sourceRules);
 if(original&&original[1]===d.start.trim()&&original[2]===d.out&&original[3]===d.setsToWin.trim()&&original[4]===d.legsToWin.trim())g[2]=d.sourceRules!;
 const m=parseHistoryCard(g);if(!m)throw Error('Vérifie la date (JJ.MM.AAAA HH:MM), les règles, les noms et tous les résultats. Un seul joueur doit avoir remporté le nombre de sets prévu.');
 m.players.forEach((p,i)=>{for(const [k,v] of Object.entries(d.players[i].stats)){if(v.trim())p.stats[k]=decimal(v);}});
 m.detail=m.players.some(p=>Object.keys(p.stats).length>0);
 return parseBridgeArchive(makeBridgeArchive([m])).matches[0];
}
/** Spatial reading follows visual rows, not OCR block/column order. */
export function visualOcrText(lines:OcrLine[]|undefined):string{
 if(!Array.isArray(lines)||lines.length>1000)return '';
 const valid=lines.filter(l=>l&&typeof l.text==='string'&&l.text.length<=1000&&[l.left,l.top,l.right,l.bottom].every(Number.isFinite)&&l.bottom>l.top&&l.right>l.left);
 const ordered=[...valid].sort((a,b)=>(a.top+a.bottom)-(b.top+b.bottom));
 const rows:{y:number;h:number;lines:OcrLine[]}[]=[];
 for(const l of ordered){const y=(l.top+l.bottom)/2,h=l.bottom-l.top;const prev=rows.at(-1);if(prev&&Math.abs(y-prev.y)<=Math.min(h,prev.h)*.45){prev.lines.push(l);}else rows.push({y,h,lines:[l]});}
 return rows.map(r=>r.lines.sort((a,b)=>a.left-b.left).map(l=>l.text).join(' ')).join('\n').slice(0,20000);
}
const DATE_SOURCE='\\d{2}[./]\\d{2}[./]\\d{4}\\s+\\d{2}:\\d{2}';
const normalize=(t:string)=>t.replace(/\u00a0/g,' ').replace(/\r/g,'').trim();
const rulePattern=/X01\s*\(\s*(\d{2,4})\s*,\s*(Straight Out|Double Out|Master Out)\s*,\s*First to\s+(\d+)\s+Sets?\s+(\d+)\s+Legs?\s*\)/i;
/** Only full, unambiguous finished cards are proposed. Partial OCR never invents fields. */
export function readImageHistoryCards(text:string,lines?:OcrLine[]):HistoryMatch[]{
 const result=new Map<string,HistoryMatch>();const raw=normalize(text).slice(0,20000);
 for(const rendition of [visualOcrText(lines),raw]){
  if(!rendition)continue;
  const dates=[...rendition.matchAll(new RegExp(DATE_SOURCE,'g'))];
  for(let i=0;i<Math.min(dates.length,100);i++){
   const date=dates[i][0].replace(/\//g,'.').replace(/\s+/g,' '),part=rendition.slice(dates[i].index!+dates[i][0].length,dates[i+1]?.index??rendition.length);
   if(!/\bFINISHED\b/i.test(part)||/\bIN PROGRESS\b/i.test(part))continue;
   const rule=rulePattern.exec(part);if(!rule)continue;
   const rest=part.slice(rule.index+rule[0].length).split(/\b(?:Joueurs|Statistiques|Moyenne|Résultat)\b/i)[0].trim();
   // Name, sets, legs and score require literal values for every ranked player.
   const flat=rest.replace(/\s+/g,' ');
   // The source's sets/legs counters can sit slightly above the name visually.
   const patterns=[
    {re:/(?:^|\s)(\d{1,2})\.\s*(.+?)\s+Sets\s*:\s*(\d+)\s+Legs\s*:\s*(\d+)\s+(\d+)(?=\s|$)/gi,order:[1,2,3,4,5]},
    {re:/(?:^|\s)Sets\s*:\s*(\d+)\s+Legs\s*:\s*(\d+)\s+(\d{1,2})\.\s*(.+?)\s+(\d+)(?=\s+Sets\s*:|$|\s+(?:Accueil|Début|Joueurs|Statistiques|Tous les jeux|Réglages))/gi,order:[3,4,1,2,5]}
   ];
   let players:string[]=[];
   for(const {re,order} of patterns){
    const candidate:string[]=[];let rank=1,end=0,match:RegExpExecArray|null;
    while((match=re.exec(flat))){const [r,name,sets,legs,remaining]=order.map(j=>match![j]);if(Number(r)!==rank||flat.slice(end,match.index).trim())break;candidate.push(`${rank}.`,name.trim(),'Sets:',sets,'Legs:',legs,remaining);rank++;end=re.lastIndex;}
    // An unparsed rank or another set counter signals an incomplete card.
    if(rank>=3&&!/^(?:\s*\d{1,2}\.\s|\s*Sets\s*:)/i.test(flat.slice(end))){players=candidate;break;}
   }
   if(!players.length)continue;
   const out=['Straight Out','Double Out','Master Out'].find(x=>x.toLowerCase()===rule[2].toLowerCase())!;
   const rules=`X01 (${rule[1]}, ${out}, First to ${rule[3]} Set${rule[3]==='1'?'':'s'} ${rule[4]} Leg${rule[4]==='1'?'':'s'})`;
   const card=parseHistoryCard([date,'FINISHED',rules,...players]);if(card)result.set(card.id,card);
  }
  // Prefer one coherent reading over merging conflicting OCR interpretations.
  if(result.size)break;
 }
 return [...result.values()];
}

const tableSpecs=[
 {header:/^Joueurs\s+Legs\s+Legs Won\s+Legs Win\s*%$/i,keys:['legsPlayed','legsWon','legsWinPct']},
 {header:/^Joueurs\s+Fl[eè]ches\s+Double\s*%\s+Triple\s*%$/i,keys:['darts','doubleHitPct','tripleHitPct']},
 {header:/^Joueurs\s+Moyenne\s*[Ø∅ø]?\s+Premi[eè]re[- ]9\s*[Ø∅ø]?\s+Points Max$/i,keys:['avg3','first9','bestVisit']},
 {header:/^Joueurs\s+60\+\s+100\+\s+140\+\s+180$/i,keys:['visits60','visits100','visits140','visits180']},
 {header:/^Joueurs\s+Max Checkout\s+Min Darts\s+Checkout\s*%$/i,keys:['bestCheckout','fastestLeg','checkoutPct']}
];
/** Exact table labels, exact player names, complete rows. Never infer absent values. */
export function addImageReport(draft:MatchDraft,text:string,lines?:OcrLine[]){
 const target=buildImageHistoryMatch(draft);
 const headers=readImageHistoryCards(text,lines);
 const signature=(m:HistoryMatch)=>JSON.stringify([m.start,m.out,m.setsToWin,m.legsToWin,m.players.map(p=>[p.name,p.sets,p.currentLegs,p.remaining])]);
 if(headers.some(m=>signature(m)!==signature(target)))throw Error('Le résultat affiché ne correspond pas à cette partie.');
 const source=visualOcrText(lines)||normalize(text),rows=source.split('\n').map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean);
 const players=draft.players.map(p=>({...p,stats:{...p.stats}}));let fields=0,conflicts=0;
 for(let i=0;i<rows.length;i++){
  const spec=tableSpecs.find(s=>s.header.test(rows[i]));if(!spec)continue;
  const parsed:Record<string,string>[]=[];let valid=true;
  for(let p=0;p<players.length;p++){
   const row=rows[i+1+p]||'',prefix=`${p+1}. ${players[p].name.trim()} `;
   if(!row.startsWith(prefix)){valid=false;break;}
   const vals=row.slice(prefix.length).split(' ');
   if(vals.length!==spec.keys.length||vals.some(v=>!/^\d+(?:[,.]\d+)?%?$/.test(v))){valid=false;break;}
   parsed.push(Object.fromEntries(spec.keys.map((k,j)=>[k,vals[j]])));
  }
  if(!valid)continue;
  for(let p=0;p<players.length;p++)for(const [k,v] of Object.entries(parsed[p])){
   if(players[p].stats[k]?.trim()){if(decimal(players[p].stats[k])!==decimal(v))conflicts++;continue;}
   players[p].stats[k]=v;fields++;
  }
 }
 const next={...draft,players};buildImageHistoryMatch(next);
 return {draft:next,fields,conflicts};
}
