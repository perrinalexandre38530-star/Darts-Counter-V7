import { PROVIDER_LABELS, type MatchProvider } from './normalize';

// Label dictionaries, not proprietary screen-layout adapters. Every value is a proposal.
export const SCAN_METRICS = [
 {key:'avg3',label:'Moyenne 3 fléchettes',max:180,decimal:true,aliases:['3 dart average','3 darts average','average 3 darts','avg 3','3da','3 dart avg','moyenne 3 flechettes','moyenne 3 darts','moyenne','average','avg']},
 {key:'first9',label:'First 9',max:180,decimal:true,aliases:['first 9 average','first 9 avg','first 9','first9','first nine','moyenne 9 premieres flechettes','moyenne 9 premieres']},
 {key:'checkoutPct',label:'Checkout (%)',max:100,decimal:true,aliases:['checkout %','checkout percentage','checkout rate','checkout pct','checkouts %','double %','doubles %','double percentage','pourcentage de checkout','pourcentage de reussite','reussite doubles','checkout']},
 {key:'checkoutSuccesses',label:'Checkouts réussis',max:10000,decimal:false,aliases:['checkouts hit','checkout successes','checkouts made','doubles hit','doubles reussis','checkouts reussis']},
 {key:'checkoutAttempts',label:'Tentatives de checkout',max:10000,decimal:false,aliases:['checkout attempts','doubles attempted','double attempts','tentatives de checkout','doubles tentes']},
 {key:'visits180',label:'180',max:10000,decimal:false,aliases:['180s','180','scores 180','180 scores','nombre de 180']},
 {key:'bestCheckout',label:'Meilleur finish',max:170,decimal:false,aliases:['highest checkout','high checkout','best checkout','highest finish','high finish','best finish','meilleur checkout','meilleur finish','plus haute finition']},
 {key:'fastestLeg',label:'Meilleure descente (fléchettes)',max:500,decimal:false,min:1,aliases:['best leg','fastest leg','best leg darts','fastest leg darts','meilleure descente','meilleur leg','manche la plus rapide']},
 {key:'bestVisit',label:'Meilleure volée',max:180,decimal:false,aliases:['highest score','highest visit','best visit','high score','meilleure volee','plus haut score']},
 {key:'darts',label:'Fléchettes jouées',max:100000,decimal:false,min:1,aliases:['darts thrown','darts played','total darts','flechettes jouees','total flechettes']},
] as const;
export type ScanMetric = typeof SCAN_METRICS[number]['key'];
export type ScanStatRows = Partial<Record<ScanMetric,[number|null,number|null]>>;
export type ScanStatDraft = {provider:MatchProvider|'unknown';rows:ScanStatRows;warnings:string[]};
export type ScanStatInputs = Partial<Record<ScanMetric,[string,string]>>;
export type SavedScanStats = {source:'awena-ocr-reviewed';provider:ScanStatDraft['provider'];score:[number,number];players:Record<string,Partial<Record<ScanMetric,number>>>};
const clean=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,' ').replace(/[^a-z0-9%]+/g,' ').trim();
const aliases = SCAN_METRICS.flatMap(m=>m.aliases.map(label=>({key:m.key,label:clean(label)}))).sort((a,b)=>b.label.length-a.label.length);
const labels = Object.entries(PROVIDER_LABELS).filter(([id])=>id!=='other').map(([id,label])=>({id:id as MatchProvider,label:clean(label)}));
const valPattern='(?:\\d{1,6}(?:[.,]\\d{1,3})?\\s*%?|[—–-])';
const numberPair=new RegExp(`^(${valPattern})\\s*(?:[|;\\t]|\\s+)\\s*(${valPattern})$`,'i');
const fraction=/^(\d{1,5})\s*\/\s*(\d{1,5})$/;
function providerFrom(text:string):ScanStatDraft['provider'] {
 const lines=text.split(/\r?\n/).map(clean);const found=new Set<MatchProvider>();
 for(const row of lines)for(const p of labels)if(row===p.label||row.replace(/ /g,'')===p.label.replace(/ /g,''))found.add(p.id);
 return found.size===1?[...found][0]!:'unknown';
}
function lookup(label:string){return aliases.find(a=>a.label===clean(label))?.key;}
export function parseScanValue(key:ScanMetric,raw:string):number|null {
 const s=raw.trim(); if(!s||/^[—–-]$/.test(s))return null;
 const m=SCAN_METRICS.find(x=>x.key===key)!;
 if(!/^\d{1,6}(?:[.,]\d{1,3})?\s*%?$/.test(s)||(!m.decimal&&/[.,]/.test(s))||(key!=='checkoutPct'&&s.includes('%')))throw Error(`${m.label} : valeur invalide.`);
 const n=Number(s.replace('%','').replace(',','.').trim());
 if(!Number.isFinite(n)||n<('min' in m?m.min:0)||n>m.max||(!m.decimal&&!Number.isInteger(n)))throw Error(`${m.label} : valeur hors limites.`);
 return n;
}
function add(rows:ScanStatRows,conflicts:Set<string>,key:ScanMetric,side:0|1,value:number|null){
 if(value===null)return;const id=`${key}:${side}`;if(conflicts.has(id))return;
 const pair=rows[key]??[null,null];if(pair[side]!==null&&pair[side]!==value){pair[side]=null;conflicts.add(id);}else pair[side]=value;rows[key]=pair;
}
function conflictWarnings(conflicts:Set<string>){return [...conflicts].map(c=>{const [key,side]=c.split(':');return `${SCAN_METRICS.find(m=>m.key===key)?.label} · joueur ${side==='0'?'A':'B'} : valeurs contradictoires, à renseigner manuellement.`;});}
function tidy(rows:ScanStatRows){for(const m of SCAN_METRICS)if(rows[m.key]?.every(v=>v===null))delete rows[m.key];return rows;}
/** Only explicit same-line labels, with a pair of values. No inference from anonymous columns. */
export function parseScanStats(text:string):ScanStatDraft {
 const rows:ScanStatRows={}, conflicts=new Set<string>(),warnings:string[]=[];
 let perLeg=false;
 for(const line of text.slice(0,30000).split(/\r?\n/)){
  const s=line.trim();if(!s)continue;
  if(/^(?:leg|manche|set)\s*#?\s*\d{1,2}\b/i.test(s)){perLeg=true;continue;}
  if(/^(?:match (?:statistics|stats|summary)|statistiques du match|resume du match|résumé du match)\s*:?$/i.test(s)){perLeg=false;continue;}
  if(perLeg){if(aliases.some(a=>clean(s).includes(a.label)))warnings.push('Statistiques situées dans une section leg/set : non reprises dans le résumé du match.');continue;}
  // Delimited rows (label | A | B or A | label | B). Fractions are supported only in this format.
  const cells=s.split(/[|;\t]/).map(x=>x.trim());let key:ScanMetric|undefined;let values:string[]=[];
  if(cells.length===3){if(lookup(cells[0]!)){key=lookup(cells[0]!);values=cells.slice(1);}else if(lookup(cells[1]!)){key=lookup(cells[1]!);values=[cells[0]!,cells[2]!];}}
  if(!key){const colon=/^(.+?)\s*[:=]\s*(.+)$/.exec(s);if(colon){const k=lookup(colon[1]!);const p=numberPair.exec(colon[2]!);if(k&&p){key=k;values=[p[1]!,p[2]!];}}
   // Label followed by two numbers, or two numbers surrounding a label. Require the exact label between/preceding values.
   if(!key){const start=new RegExp(`^(.+?)\\s+(${valPattern})\\s+(${valPattern})$`,'i').exec(s);if(start&&lookup(start[1]!)){key=lookup(start[1]!);values=[start[2]!,start[3]!];}}
   if(!key){const middle=new RegExp(`^(${valPattern})\\s+(.+?)\\s+(${valPattern})$`,'i').exec(s);if(middle&&lookup(middle[2]!)){key=lookup(middle[2]!);values=[middle[1]!,middle[3]!];}}
  }
  if(!key||values.length!==2)continue;
  for(const side of [0,1] as const){const v=values[side]!;try{
   const f=fraction.exec(v);if(f&&key==='checkoutPct'){const hits=parseScanValue('checkoutSuccesses',f[1]!)!,attempts=parseScanValue('checkoutAttempts',f[2]!)!;if(hits>attempts)throw Error('Checkouts réussis supérieurs aux tentatives.');add(rows,conflicts,'checkoutSuccesses',side,hits);add(rows,conflicts,'checkoutAttempts',side,attempts);continue;}
   // Bare 'checkout' without % is ambiguous (finish, count, rate).
   if(key==='checkoutPct'&&!v.includes('%')&&clean(s).match(/^(checkout|\d+ checkout)\s/)&&!/checkout\s*%/i.test(s))continue;
   add(rows,conflicts,key,side,parseScanValue(key,v));
  }catch{warnings.push(`${SCAN_METRICS.find(m=>m.key===key)?.label} · valeur non retenue (${side===0?'A':'B'}).`);}}
 }
 return {provider:providerFrom(text),rows:tidy(rows),warnings:[...new Set([...warnings,...conflictWarnings(conflicts)])]};
}
export function mergeScanStats(drafts:readonly ScanStatDraft[]):ScanStatDraft {
 const rows:ScanStatRows={},conflicts=new Set<string>();const providers=new Set(drafts.map(d=>d.provider).filter(p=>p!=='unknown'));
 // A conflict inside a page must not be resolved silently by another page.
 for(const d of drafts)for(const m of SCAN_METRICS)for(const side of [0,1] as const)if(d.warnings.includes(conflictWarnings(new Set([`${m.key}:${side}`]))[0]!))conflicts.add(`${m.key}:${side}`);
 for(const d of drafts)for(const m of SCAN_METRICS)for(const side of [0,1] as const)add(rows,conflicts,m.key,side,d.rows[m.key]?.[side]??null);
 return {provider:providers.size===1?[...providers][0]!:'unknown',rows:tidy(rows),warnings:[...new Set([...drafts.flatMap(d=>d.warnings),...conflictWarnings(conflicts),...(providers.size>1?['Applications différentes : vérifie que les statistiques portent sur le même match.']:[])])]};
}
export const scanInputs=(rows:ScanStatRows):ScanStatInputs=>Object.fromEntries(SCAN_METRICS.filter(m=>rows[m.key]).map(m=>[m.key,rows[m.key]!.map(v=>v===null?'':String(v))]));
export function parseScanInputs(inputs:ScanStatInputs):ScanStatRows {
 const rows:ScanStatRows={};for(const m of SCAN_METRICS){const pair=inputs[m.key];if(pair)rows[m.key]=[parseScanValue(m.key,pair[0]),parseScanValue(m.key,pair[1])];}
 for(const side of [0,1] as const){const h=rows.checkoutSuccesses?.[side],a=rows.checkoutAttempts?.[side],p=rows.checkoutPct?.[side];if(h!=null&&a!=null&&(h>a||(p!=null&&a>0&&Math.abs(p-h/a*100)>1.01)))throw Error('Checkouts incohérents : vérifie réussites, tentatives et pourcentage.');}
 return tidy(rows);
}
export function saveScanStats(draft:ScanStatDraft,aId:string,bId:string,score:[number,number]):SavedScanStats|undefined {
 if(!aId||!bId||aId===bId)throw Error('Adversaires inconnus.');
 const rows=parseScanInputs(scanInputs(draft.rows));if(!Object.keys(rows).length)return undefined;
 const players:SavedScanStats['players']={[aId]:{},[bId]:{}};for(const m of SCAN_METRICS)for(const side of [0,1] as const){const value=rows[m.key]?.[side];if(value!=null)players[side===0?aId:bId]![m.key]=value;}
 return {source:'awena-ocr-reviewed',provider:draft.provider,score,players};
}
export function restoreScanStats(report:SavedScanStats|undefined,aId:string,bId:string):ScanStatDraft|null {
 if(report?.source!=='awena-ocr-reviewed'||!report.players||!report.players[aId]||!report.players[bId])return null;
 const rows:ScanStatRows={};for(const m of SCAN_METRICS){const a=report.players[aId]?.[m.key],b=report.players[bId]?.[m.key];if(typeof a==='number'||typeof b==='number')rows[m.key]=[typeof a==='number'?a:null,typeof b==='number'?b:null];}
 try{return {provider:report.provider,rows:parseScanInputs(scanInputs(rows)),warnings:[]};}catch{return null;}
}
