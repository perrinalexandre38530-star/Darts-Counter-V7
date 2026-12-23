/** Local, deliberately non-importable adapter evidence. No database or network access. */
import {historyAdapter,parseInstalledHistoryBundle} from './historyAdapters';
import {parseHistoryCard} from './historyBridge';
export const SAMPLE_SCHEMA='mss.history.adapter-sample.v1';
export const SAMPLE_ROLES=['history','result','stats','impacts'] as const;
export type SampleRole=typeof SAMPLE_ROLES[number];
export type SampleScreen={role:SampleRole;kind:'image';mime:'image/png'|'image/jpeg'|'image/webp';base64:string}|{role:SampleRole;kind:'xml-text';package:string;groups:string[][]};
export const MAX_SAMPLE_FILE=4_000_000;
export const MAX_SAMPLE_BYTES=16_000_000;
const PACKAGE=/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/;
export function isAdapterSamplePackage(pkg:string){return PACKAGE.test(pkg)&&pkg!=='android'&&!/^com\.android\./i.test(pkg)&&!/^com\.multisportsscoring\.app(?:\.|$)/i.test(pkg);}
const clean=(text:string)=>text.replace(/\s+/g,' ').trim();
const checkRole=(role:SampleRole)=>{if(!SAMPLE_ROLES.includes(role))throw Error('Type d’écran inconnu.');};
export function sampleXml(raw:string,role:SampleRole):SampleScreen{
 checkRole(role);
 if(raw.length>MAX_SAMPLE_FILE||/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('XML trop volumineux ou non autorisé.');
 const doc=new DOMParser().parseFromString(raw,'application/xml');
 if(doc.querySelector('parsererror')||doc.documentElement.tagName!=='hierarchy')throw Error('XML Android invalide.');
 const nodes=Array.from(doc.querySelectorAll('node'));
 if(!nodes.length||nodes.length>20000)throw Error('Arbre Android vide ou trop volumineux.');
 const pkg=nodes[0]?.getAttribute('package')||'';
 if(!isAdapterSamplePackage(pkg))throw Error('Ouvre l’écran de l’application de fléchettes, pas MSS ni les réglages Android.');
 // The outermost selected app is the only permitted source. Ignore other packages and attributes (IDs, coordinates, etc.).
 const groups:string[][]=[];let total=0;
 const allowed=(node:Element)=>{let n:Element|null=node;let depth=0;while(n?.tagName==='node'){if(++depth>80||n.getAttribute('package')!==pkg||n.getAttribute('password')==='true')return false;n=n.parentElement;}return true;};
 for(const n of nodes){if(!allowed(n))continue;
  const children=Array.from(n.children).filter(c=>c.tagName==='node'&&allowed(c));
  const row=children.map(c=>clean(c.getAttribute('text')||c.getAttribute('content-desc')||'')).filter(Boolean);
  // Preserve direct leaf labels without including duplicated nested nodes.
  const own=clean(n.getAttribute('text')||n.getAttribute('content-desc')||'');
  if(own&&!row.length&&!(n.parentElement?.tagName==='node'&&n.parentElement.getAttribute('package')===pkg))row.push(own);
  if(row.length){if(row.length>200||row.some(v=>v.length>1000))throw Error('Écran XML trop dense.');total+=row.reduce((sum,v)=>sum+v.length,0);if(groups.length>=5000||total>250000)throw Error('Écran XML trop dense.');groups.push(row);}
 }
 if(!groups.length)throw Error('Aucun texte lisible : ajoute une capture d’écran à la place.');
 return {role,kind:'xml-text',package:pkg,groups};
}
export async function sampleFile(file:File,role:SampleRole):Promise<SampleScreen>{
 checkRole(role);if(!file.size||file.size>MAX_SAMPLE_FILE)throw Error('Fichier vide ou supérieur à 4 Mo.');
 if(/\.xml$/i.test(file.name)||['text/xml','application/xml'].includes(file.type))return sampleXml(await file.text(),role);
 const bytes=new Uint8Array(await file.arrayBuffer());
 let mime:'image/png'|'image/jpeg'|'image/webp';
 if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))mime='image/png';
 else if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)mime='image/jpeg';
 else if(String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')mime='image/webp';
 else throw Error('Capture PNG, JPEG, WebP ou XML attendue.');
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {role,kind:'image',mime,base64:btoa(binary)};
}
export function sampleSize(screens:SampleScreen[]){return screens.reduce((sum,s)=>sum+new TextEncoder().encode(JSON.stringify(s)).length,0);}
export function makeAdapterSample(label:string,version:string,screens:SampleScreen[]){
 const app=clean(label),appVersion=clean(version);
 if(!app||app.length>80||appVersion.length>80)throw Error('Précise le nom de l’application (80 caractères maximum).');
 if(screens.length<2||screens.length>8||!screens.some(s=>s.role==='history')||!screens.some(s=>s.role==='result'))throw Error('Ajoute au moins l’historique et le résultat d’une même partie (8 écrans maximum).');
 const packages=new Set(screens.flatMap(s=>s.kind==='xml-text'?[s.package]:[]));
 if(packages.size>1)throw Error('Les XML proviennent de plusieurs applications.');
 const pkg=[...packages][0]||null;
 const sample={schema:SAMPLE_SCHEMA,app,appVersion,package:pkg,knownAdapter:pkg?!!historyAdapter(pkg):false,screens};
 if(new TextEncoder().encode(JSON.stringify(sample)).length>MAX_SAMPLE_BYTES)throw Error('Lot supérieur à 16 Mo : retire des écrans ou réduis leur taille.');
 return sample;
}

/** Replay a real XML sample against a verified adapter without writing anything.
 * Screenshots deliberately never masquerade as XML or verified match data. */
export function replayAdapterSample(sample:ReturnType<typeof makeAdapterSample>){
 const adapter=sample.package?historyAdapter(sample.package):undefined;
 if(!adapter)throw Error('Aucun adaptateur validé pour ce paquet. Capture de diagnostic uniquement.');
 const xml=sample.screens.filter((s):s is Extract<SampleScreen,{kind:'xml-text'}>=>s.kind==='xml-text');
 const history=xml.filter(s=>s.role==='history').flatMap(s=>s.groups),pages=xml.filter(s=>s.role!=='history').map(s=>s.groups);
 if(!history.length||!xml.some(s=>s.role==='result'))throw Error('Le rejeu exige un XML de liste et un XML du résultat.');
 const signatures=new Set(pages.flat().map(parseHistoryCard).filter(m=>m!==null).map(m=>JSON.stringify([m.rules,m.players.map(p=>[p.name,p.sets,p.currentLegs,p.remaining])])));
 if(signatures.size>1)throw Error('Plusieurs résultats différents dans les écrans de détail. Prépare une partie à la fois.');
 return parseInstalledHistoryBundle({schema:adapter.format,package:adapter.package,history,details:[{pages}]});
}

/** Named XML files from the guided ADB capture. Validate the whole batch
 * before returning it; a wrong package or missing role never partially loads. */
export function sampleWizardRole(name:string):SampleRole{
 const match=/^\d{2}-(history|result|stats|impacts)(?:-\d+)?\.xml$/i.exec(name);
 if(!match)throw Error('Nom XML non reconnu : utilise les fichiers créés par l’assistant Android.');
 return match[1]!.toLowerCase() as SampleRole;
}
export async function sampleWizardFiles(files:File[]){
 if(files.length<2||files.length>8)throw Error('Sélectionne 2 à 8 XML d’une même partie.');
 const screens:SampleScreen[]=[];
 for(const file of [...files].sort((a,b)=>a.name.localeCompare(b.name))){
  const item=await sampleFile(file,sampleWizardRole(file.name));
  if(item.kind!=='xml-text')throw Error('Le lot de l’assistant Android doit contenir uniquement du XML.');
  screens.push(item);
  if(sampleSize(screens)>MAX_SAMPLE_BYTES-1000)throw Error('Lot trop volumineux.');
 }
 if(new Set(screens.map(s=>s.kind==='xml-text'?s.package:'')).size!==1)throw Error('Plusieurs applications dans le lot.');
 if(!screens.some(s=>s.role==='history')||!screens.some(s=>s.role==='result'))throw Error('Historique et résultat obligatoires.');
 return screens;
}
