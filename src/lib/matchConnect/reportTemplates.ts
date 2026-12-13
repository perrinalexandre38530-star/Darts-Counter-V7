import { REPORT_KEYS, validateReportZones, type ReportZones, type ReportReadings, type ReportValues } from './finishedReport';
import { MATCH_PROVIDERS, type MatchProvider } from './normalize';

// Only geometry and labels are stored. No images, player identities or match data.
export type ReportTemplate = { version:1; id:string; provider:MatchProvider; label:string; width:number; height:number; zones:ReportZones };
export const REPORT_TEMPLATE_STORAGE='mss_match_connect_report_templates_v1';
export const MAX_REPORT_TEMPLATES=40;
const required=['nameA','nameB','scoreA','scoreB'] as const;
const dimension=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0&&n<=20000;
export function parseReportTemplate(value:unknown):ReportTemplate {
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Modèle invalide.');
 const r=value as Record<string,unknown>;
 if(r.version!==1||typeof r.id!=='string'||!/^[-a-zA-Z0-9_]{1,80}$/.test(r.id)||!MATCH_PROVIDERS.includes(r.provider as MatchProvider)||typeof r.label!=='string'||!r.label.trim()||r.label.trim().length>80)throw Error('Identifiant, version ou application du modèle invalide.');
 if(!dimension(r.width)||!dimension(r.height)||r.width*r.height>30000000)throw Error('Dimensions du modèle invalides.');
 if(!r.zones||typeof r.zones!=='object'||Array.isArray(r.zones))throw Error('Zones manquantes.');
 const raw=r.zones as Record<string,unknown>,zones:ReportZones={};
 for(const k of Object.keys(raw))if(!REPORT_KEYS.includes(k as typeof REPORT_KEYS[number]))throw Error('Champ inconnu dans le modèle.');
 for(const k of REPORT_KEYS){const z=raw[k];if(z===undefined)continue;if(!Array.isArray(z)||z.length!==4||!z.every(n=>typeof n==='number'&&Number.isInteger(n)))throw Error('Zone invalide.');zones[k]=[z[0],z[1],z[2],z[3]];}
 if(required.some(k=>!zones[k]))throw Error('Délimite les deux noms et les deux scores finaux.');
 validateReportZones(zones);
 return {version:1,id:r.id,provider:r.provider as MatchProvider,label:r.label.trim(),width:r.width,height:r.height,zones};
}
export function templateMatches(t:ReportTemplate,provider:string,width:number,height:number):boolean {
 // Exact pixel dimensions by design: a similar aspect ratio does not prove identical layout.
 return t.provider===provider&&t.width===width&&t.height===height;
}
export function reportCoreRead(values:ReportValues,readings:ReportReadings):boolean {
 return required.every(k=>{const r=readings[k];return !!r&&r.confidence!=null&&Number.isFinite(r.confidence)&&r.confidence>=65&&!!values[k]?.trim();});
}
export function decodeReportTemplates(raw:string|null):ReportTemplate[] {
 if(!raw)return [];
 if(raw.length>150000)throw Error('Bibliothèque de modèles trop volumineuse.');
 const list:unknown=JSON.parse(raw);if(!Array.isArray(list)||list.length>MAX_REPORT_TEMPLATES)throw Error('Bibliothèque de modèles invalide.');
 const result:ReportTemplate[]=[],ids=new Set<string>();
 for(const item of list){const t=parseReportTemplate(item);if(ids.has(t.id))throw Error('Identifiant de modèle en double.');ids.add(t.id);result.push(t);}
 return result;
}
type TemplateStorage=Pick<Storage,'getItem'|'setItem'>;
export function readReportTemplates(storage:TemplateStorage):ReportTemplate[]{return decodeReportTemplates(storage.getItem(REPORT_TEMPLATE_STORAGE));}
export function updateReportTemplates(storage:TemplateStorage,change:(old:ReportTemplate[])=>ReportTemplate[]):ReportTemplate[]{
 const next=decodeReportTemplates(JSON.stringify(change(readReportTemplates(storage))));
 storage.setItem(REPORT_TEMPLATE_STORAGE,JSON.stringify(next));return next;
}
export function suggestReportSwap(values:ReportValues,names:[string,string]):boolean|null {
 const norm=(s:string)=>s.trim().normalize('NFC').toLowerCase().replace(/\s+/g,' ');
 const a=norm(values.nameA||''),b=norm(values.nameB||''),x=norm(names[0]),y=norm(names[1]);
 if(!a||!b||!x||!y||x===y)return null;
 if(a===x&&b===y)return false;if(a===y&&b===x)return true;return null;
}
