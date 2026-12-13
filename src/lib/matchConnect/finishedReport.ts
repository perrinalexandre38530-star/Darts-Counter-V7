import { SCAN_METRICS, parseScanInputs, parseScanValue, type ScanStatDraft, type ScanStatInputs, type ScanMetric } from './scanStats';
import type { Zone } from './bridgeCalibration';
import { recognizeScoreImages, type ScoreCaptureDraft } from '../tournaments/scoreCapture';
import type { ZoneReading } from './bridgeImageTest';

export const REPORT_KEYS = ['nameA','nameB','scoreA','scoreB',...SCAN_METRICS.flatMap(m=>[`${m.key}:0`,`${m.key}:1`] as const)] as const;
export type ReportKey = typeof REPORT_KEYS[number];
export type ReportZones = Partial<Record<ReportKey,Zone>>;
export type ReportReadings = Partial<Record<ReportKey,ZoneReading>>;
export type ReportValues = Partial<Record<ReportKey,string>>;
const norm=(s:string)=>s.trim().normalize('NFC').toLowerCase().replace(/\s+/g,' ');
export function validateReportZones(zones:ReportZones) {
 const entries=REPORT_KEYS.filter(k=>zones[k]).map(k=>[k,zones[k]!] as const);
 if(!entries.length)throw Error('Sélectionne au moins une zone.');
 for(const [k,z] of entries)if(z.length!==4||!z.every(v=>Number.isInteger(v)&&v>=0&&v<=10000)||z[2]-z[0]<50||z[3]-z[1]<50)throw Error(`Zone ${k} trop petite ou invalide.`);
 for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){const [ka,a]=entries[i]!,[kb,b]=entries[j]!;if(Math.min(a[2],b[2])>Math.max(a[0],b[0])&&Math.min(a[3],b[3])>Math.max(a[1],b[1]))throw Error(`Zones superposées : ${ka} et ${kb}.`);}
 return entries;
}
export function valuesFromReportReadings(readings:ReportReadings):ReportValues {
 const values:ReportValues={};
 for(const k of REPORT_KEYS){const row=readings[k];if(!row||row.confidence==null||!Number.isFinite(row.confidence)||row.confidence<65)continue;
 const text=row.text.trim();if(k==='nameA'||k==='nameB'){if(text.length<=120&&!/[\r\n]/.test(text))values[k]=text;}
 else if(k==='scoreA'||k==='scoreB'){if(/^\d{1,2}$/.test(text))values[k]=text;}
 else {try{const v=parseScanValue(k.split(':')[0] as ScanMetric,text);if(v!==null)values[k]=String(v);}catch{/* ambiguous field stays blank */}}}
 return values;
}
/** An explicitly reviewed report, never a provider-authenticated match or generated visits. */
export function buildFinishedReport(values:ReportValues, names:[string,string], bestOf:number, provider:ScanStatDraft['provider'], swapped:boolean):ScoreCaptureDraft {
 if(!Number.isInteger(bestOf)||bestOf<1||bestOf>99||bestOf%2!==1)throw Error('BO en legs invalide.');
 const left=String(values.nameA||'').trim(),right=String(values.nameB||'').trim();
 if(!left||!right||left.length>120||right.length>120||norm(left)===norm(right))throw Error('Renseigne les deux noms distincts tels qu’ils figurent sur le rapport.');
 if(!names[0].trim()||!names[1].trim()||norm(names[0])===norm(names[1]))throw Error('Deux adversaires MSS distincts sont nécessaires.');
 const raw=[values.scoreA,values.scoreB];if(raw.some(v=>!/^\d{1,2}$/.test(v||'')))throw Error('Renseigne les deux scores finaux en legs.');
 const scores=raw.map(Number) as [number,number];const wins=Math.ceil(bestOf/2);
 if(scores[0]===scores[1]||Math.max(...scores)!==wins)throw Error(`Résultat incompatible avec BO${bestOf} : ${wins} legs gagnants attendus.`);
 const inputs:ScanStatInputs={};for(const m of SCAN_METRICS){const a=values[`${m.key}:0`]||'',b=values[`${m.key}:1`]||'';inputs[m.key]=swapped?[b,a]:[a,b];}
 const [scoreA,scoreB]=swapped?[scores[1],scores[0]]:scores;
 return {source:'photo',scoreA,scoreB,legs:[],rawText:'',confidence:null,warnings:['Rapport terminé relu manuellement ; aucune volée déduite.'],reportedStats:{provider,rows:parseScanInputs(inputs),warnings:[]},scoreCandidates:[[scoreA!,scoreB!]]};
}
/** Single local worker, one crop per selected value. No upload of image pixels. */
export async function readFinishedReport(file:Blob,zones:ReportZones,onProgress?:(s:string)=>void):Promise<ReportReadings>{
 const entries=validateReportZones(zones);if(file.size>12*1024*1024||!file.type.startsWith('image/'))throw Error('Image de 12 Mo maximum attendue.');
 const url=URL.createObjectURL(file);
 try{const img=new Image();await new Promise<void>((ok,no)=>{img.onload=()=>ok();img.onerror=()=>no(Error('Image illisible.'));img.src=url;});const w=img.naturalWidth,h=img.naturalHeight;if(!w||!h||w*h>30000000)throw Error('Dimensions de capture invalides.');
 const blobs:Blob[]=[];for(const [,z] of entries){const x=Math.floor(z[0]*w/10000),y=Math.floor(z[1]*h/10000),cw=Math.ceil(z[2]*w/10000)-x,ch=Math.ceil(z[3]*h/10000)-y;
 const scale=Math.min(4,Math.max(1,90/ch),1200/Math.max(cw,ch)),canvas=document.createElement('canvas'),pad=12;canvas.width=Math.max(1,Math.round(cw*scale))+pad*2;canvas.height=Math.max(1,Math.round(ch*scale))+pad*2;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas indisponible.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,x,y,cw,ch,pad,pad,canvas.width-pad*2,canvas.height-pad*2);blobs.push(await new Promise<Blob>((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('Découpage impossible.')),'image/png')));}
 const results=await recognizeScoreImages(blobs,onProgress,true);return Object.fromEntries(entries.map(([k],i)=>[k,results[i]!])) as ReportReadings;
 }finally{URL.revokeObjectURL(url);}
}
export const REPORT_DEMO_ZONES:ReportZones={nameA:[500,1300,3600,2200],nameB:[6400,1300,9500,2200],scoreA:[500,2400,3600,3500],scoreB:[6400,2400,9500,3500],'avg3:0':[500,3800,3600,4600],'avg3:1':[6400,3800,9500,4600],'first9:0':[500,4800,3600,5600],'first9:1':[6400,4800,9500,5600],'checkoutPct:0':[500,5800,3600,6600],'checkoutPct:1':[6400,5800,9500,6600],'visits180:0':[500,6800,3600,7600],'visits180:1':[6400,6800,9500,7600],'fastestLeg:0':[500,7800,3600,8600],'fastestLeg:1':[6400,7800,9500,8600]};
