import { decodeReportTemplates, parseReportTemplate, MAX_REPORT_TEMPLATES, type ReportTemplate } from './reportTemplates';
import { buildFinishedReport, type ReportValues, type ReportKey } from './finishedReport';
import { SCAN_METRICS, parseScanValue, type ScanStatDraft } from './scanStats';
import { MATCH_PROVIDERS, type MatchProvider } from './normalize';

export const MAX_REPORT_PAGES=6;
export const TEMPLATE_PACK_SCHEMA='mss.match-connect.report-templates.v1';
export const MAX_TEMPLATE_PACK_LENGTH=160000;

/** Export only allowlisted template geometry. No images, tokens or match data. */
export function encodeTemplatePack(templates:readonly ReportTemplate[]):string {
 const clean=decodeReportTemplates(JSON.stringify(templates));
 return JSON.stringify({schema:TEMPLATE_PACK_SCHEMA,templates:clean},null,2);
}
export function decodeTemplatePack(raw:string):ReportTemplate[]{
 if(raw.length>MAX_TEMPLATE_PACK_LENGTH)throw Error('Fichier de modèles trop volumineux.');
 const value=JSON.parse(raw);
 if(!value||typeof value!=='object'||Array.isArray(value)||value.schema!==TEMPLATE_PACK_SCHEMA||!Array.isArray(value.templates))throw Error('Fichier de modèles MATCH CONNECT v1 attendu.');
 return decodeReportTemplates(JSON.stringify(value.templates));
}
function signature(t:ReportTemplate){return JSON.stringify([t.provider,t.width,t.height,Object.entries(t.zones).sort(([a],[b])=>a.localeCompare(b))]);}
/** An import is atomic: conflicts never overwrite a local calibration. */
export function mergeTemplatePack(local:readonly ReportTemplate[],incoming:readonly ReportTemplate[]){
 const next=decodeReportTemplates(JSON.stringify(local));let added=0,skipped=0;
 for(const row of decodeReportTemplates(JSON.stringify(incoming))){
  const t=parseReportTemplate(row),sameId=next.find(x=>x.id===t.id);
  if(sameId&&signature(sameId)!==signature(t))throw Error(`Identifiant de modèle déjà utilisé : ${t.label}. Aucun modèle importé.`);
  if(sameId||next.some(x=>signature(x)===signature(t))){skipped++;continue;}
  if(next.some(x=>x.provider===t.provider&&x.width===t.width&&x.height===t.height&&x.label.toLowerCase()===t.label.toLowerCase()))throw Error(`Nom de modèle déjà utilisé : ${t.label}. Aucun modèle importé.`);
  if(next.length>=MAX_REPORT_TEMPLATES)throw Error('40 modèles maximum. Aucun modèle importé : libère de la place.');
  next.push(t);added++;
 }
 return {templates:next,added,skipped};
}

// Only reviewed text values are retained in memory. All pages use tournament A/B order.
export type ReviewedReportPage={provider:MatchProvider;values:ReportValues};
const norm=(s:string)=>s.trim().normalize('NFC').toLowerCase().replace(/\s+/g,' ');
function name(s:string|undefined){const v=(s||'').trim();if(!v||v.length>120||/[\r\n]/.test(v))throw Error('Deux noms lisibles sont nécessaires sur chaque page.');return v;}
export function prepareReportPage(values:ReportValues,provider:ScanStatDraft['provider'],swapped:boolean):ReviewedReportPage{
 if(!MATCH_PROVIDERS.includes(provider as MatchProvider))throw Error('Sélectionne la même application source pour toutes les pages.');
 const a=name(values[swapped?'nameB':'nameA']),b=name(values[swapped?'nameA':'nameB']);
 if(norm(a)===norm(b))throw Error('Les deux noms doivent être distincts.');
 const result:ReportValues={nameA:a,nameB:b};
 const sa=(values[swapped?'scoreB':'scoreA']||'').trim(),sb=(values[swapped?'scoreA':'scoreB']||'').trim();
 if(sa||sb){if(!/^\d{1,2}$/.test(sa)||!/^\d{1,2}$/.test(sb))throw Error('Renseigne les deux scores finaux, ou laisse les deux vides sur une page complémentaire.');result.scoreA=String(Number(sa));result.scoreB=String(Number(sb));}
 for(const m of SCAN_METRICS)for(const side of [0,1] as const){const src=`${m.key}:${swapped?1-side:side}` as ReportKey;const n=parseScanValue(m.key,values[src]||'');if(n!==null)result[`${m.key}:${side}`]=String(n);}
 if(!sa&&!SCAN_METRICS.some(m=>result[`${m.key}:0`]!==undefined||result[`${m.key}:1`]!==undefined))throw Error('Cette page ne contient aucune statistique exploitable.');
 return {provider:provider as MatchProvider,values:result};
}
export function mergeReviewedReportPages(pages:readonly ReviewedReportPage[],names:[string,string],bestOf:number){
 if(!pages.length||pages.length>MAX_REPORT_PAGES)throw Error('Entre 1 et 6 pages attendues.');
 const first=pages[0]!;const base=first.values;
 // A final result is mandatory on the first page. Complementary pages may omit it.
 buildFinishedReport({nameA:base.nameA,nameB:base.nameB,scoreA:base.scoreA,scoreB:base.scoreB},names,bestOf,first.provider,false);
 const result:ReportValues={nameA:base.nameA,nameB:base.nameB,scoreA:base.scoreA,scoreB:base.scoreB};
 const conflicts=new Set<ReportKey>();
 for(const p of pages){
  if(p.provider!==first.provider)throw Error('Applications différentes : pages non regroupées.');
  const v=p.values;
  if(norm(name(v.nameA))!==norm(name(base.nameA))||norm(name(v.nameB))!==norm(name(base.nameB)))throw Error('Adversaires ou ordre des colonnes différents. Réaligne la page avant de l’ajouter.');
  if(v.scoreA!==undefined||v.scoreB!==undefined){if(v.scoreA!==base.scoreA||v.scoreB!==base.scoreB)throw Error('Scores finaux contradictoires : pages non regroupées.');}
  for(const m of SCAN_METRICS)for(const side of [0,1] as const){const k=`${m.key}:${side}` as ReportKey;const n=parseScanValue(m.key,v[k]||'');if(n===null||conflicts.has(k))continue;const s=String(n);if(result[k]!==undefined&&result[k]!==s){delete result[k];conflicts.add(k);}else result[k]=s;}
 }
 return {provider:first.provider,values:result,conflicts:[...conflicts]};
}
