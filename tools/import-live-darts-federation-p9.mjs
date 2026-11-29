/** Import an explicitly authorised JSON export. Default is a local dry-run, not a scraper. */
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const validUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
const required=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max;
const score=v=>Number.isInteger(v)&&v>=0&&v<=100;
const MAX_BYTES=480000;
export function prepareFederationBatches(input, today=new Date().toISOString().slice(0,10)) {
 if(!input||input.schemaVersion!==1||!required(input.sourceName,90)||!required(input.sourceId,56)||!/^[a-z0-9_-]{2,56}$/.test(input.sourceId)||!validUrl(input.sourceUrl)||!Array.isArray(input.results)||!input.results.length) throw Error('Export invalide : schemaVersion 1, sourceId minuscule stable, sourceName, URL HTTPS et results requis.');
 const {results,rightsConfirmed,...meta}=input; // rights never inferred from the file
 const base={...meta,rightsConfirmed:true};
 const periods=new Map(),seen=new Set();
 for(const [i,row] of results.entries()) {
   const fail=()=>{throw Error(`Résultat ${i+1} invalide (ID, date, joueurs, score ou URL). Aucun lot envoyé.`);};
   if(!row||!required(row.id,120)||!required(row.competition,140)||!/^\d{4}-\d{2}-\d{2}$/.test(row.playedOn||'')||row.playedOn<'1975-01-01'||row.playedOn>today||!Number.isFinite(Date.parse(row.playedOn))||new Date(row.playedOn).toISOString().slice(0,10)!==row.playedOn||!required(row.winner?.name,100)||!required(row.loser?.name,100)||row.winner.name.trim()===row.loser.name.trim()||!score(row.winner.score)||!score(row.loser.score)||row.winner.score<=row.loser.score||(row.sourceUrl&&!validUrl(row.sourceUrl))) fail();
   const key=JSON.stringify([row.id.trim(),row.playedOn]);if(seen.has(key))throw Error(`ID de match dupliqué à la ligne ${i+1}.`);seen.add(key);
   const month=row.playedOn.slice(0,7);const group=periods.get(month)||[];group.push(row);periods.set(month,group);
 }
 const batches=[];for(const [month,rows] of [...periods].sort(([a],[b])=>a.localeCompare(b))) {
   let lot=[],size=Buffer.byteLength(JSON.stringify({...base,results:[]}));
   const flush=()=>{if(lot.length)batches.push({month,body:{...base,results:lot}});lot=[];size=Buffer.byteLength(JSON.stringify({...base,results:[]}));};
   for(const row of rows){const bytes=Buffer.byteLength(JSON.stringify(row))+1;if(size+bytes>MAX_BYTES||lot.length>=1000)flush();if(size+bytes>MAX_BYTES)throw Error('Résultat trop volumineux.');lot.push(row);size+=bytes;}flush();
 }
 return batches;
}
async function main(){
 const [file,...flags]=process.argv.slice(2);if(!file||flags.some(x=>!['--send','--rights-confirmed'].includes(x)))throw Error('Usage : node tools/import-live-darts-federation-p9.mjs export.json [--send --rights-confirmed]');
 const input=JSON.parse(await fs.readFile(file,'utf8'));const batches=prepareFederationBatches(input);
 console.log(`${input.sourceName} : ${input.results.length} matchs validés, ${batches.length} lot(s) mensuels.`);
 if(!flags.includes('--send')){console.log('Simulation locale uniquement : aucun envoi.');return;}
 if(!flags.includes('--rights-confirmed'))throw Error('Confirmer explicitement les droits de réutilisation et de publication : --rights-confirmed.');
 const base=process.env.MSS_LIVE_BASE_URL, token=process.env.LIVE_OFFICIAL_INGEST_TOKEN;
 if(!validUrl(base)||!token)throw Error('MSS_LIVE_BASE_URL HTTPS et LIVE_OFFICIAL_INGEST_TOKEN requis.');
 const endpoint=new URL('/api/sports-live/darts/results-import',base);
 for(const [i,batch] of batches.entries()){
   const response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(batch.body)});
   const status=await response.json().catch(()=>null);
   if(!response.ok||status?.ok!==true||status.imported!==batch.body.results.length||status.rejected>0)throw Error(`Lot ${i+1}/${batches.length} (${batch.month}) non entièrement confirmé (HTTP ${response.status}). Vérifier R2 ; relance possible avec les mêmes IDs.`);
   console.log(`Lot ${i+1}/${batches.length} · ${batch.month} · ${status.imported} acceptés.`);
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
