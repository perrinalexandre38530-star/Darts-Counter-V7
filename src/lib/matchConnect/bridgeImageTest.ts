import {ZONE_KEYS,makeCalibration,type BridgeCalibration,type ZoneKey,type Zone} from './bridgeCalibration';
import {validateLiveDraft} from './live';
import {recognizeScoreImages} from '../tournaments/scoreCapture';

export type ZoneReading={text:string;confidence:number|null};
export type ZoneReadings=Record<ZoneKey,ZoneReading>;
const nameKey=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/\s+/g,' ');
/** Same geometry for the local test and the live calibration. Coordinates are normalized. */
export function pixelZone(z:Zone,w:number,h:number):[number,number,number,number]{
 const l=Math.floor(z[0]*w/10000),t=Math.floor(z[1]*h/10000),r=Math.ceil(z[2]*w/10000),b=Math.ceil(z[3]*h/10000);
 return [l,t,Math.min(w,r)-l,Math.min(h,b)-t];
}
export function checkBridgeImage(c:BridgeCalibration,readings:ZoneReadings){
 const errors:string[]=[];
 for(const k of ZONE_KEYS){const row=readings[k];if(!row||!row.text.trim())errors.push(`${k} : aucun texte reconnu.`);else if(row.confidence==null||!Number.isFinite(row.confidence)||row.confidence<65)errors.push(`${k} : confiance OCR insuffisante.`);}
 const names=[readings.nameA?.text.trim()||'',readings.nameB?.text.trim()||''];
 for(const i of [0,1] as const)if(nameKey(names[i]!)!==nameKey(c.names[i]))errors.push(`Nom ${i===0?'gauche':'droite'} différent de la calibration.`);
 function value(k:ZoneKey,max:number){const s=readings[k]?.text.trim()||'';if(!/^\d{1,4}$/.test(s)||Number(s)>max){errors.push(`${k} : nombre unique hors limites ou ambigu.`);return null;}return Number(s);}
 const remaining=[value('remainingA',c.startScore),value('remainingB',c.startScore)],legs=[value('legsA',Math.ceil(c.bestOf/2)),value('legsB',Math.ceil(c.bestOf/2))];
 if(!errors.length){try{const ended=Math.max(...legs as number[])===Math.ceil(c.bestOf/2);validateLiveDraft({provider:'other',bestOf:c.bestOf,startScore:c.startScore,legs,remaining:ended?null:remaining,lastVisit:[null,null],active:null});}catch(e){errors.push(String((e as Error).message));}}
 return {ok:errors.length===0,errors,names,remaining,legs};
}
/** Local image only, no requests containing image data. One worker for the six crops. */
export async function testBridgeImage(file:Blob,calibration:BridgeCalibration,onProgress?:(s:string)=>void):Promise<ZoneReadings>{
 const c=makeCalibration(calibration,calibration.names,calibration.bestOf,calibration.startScore);
 if(file.size>12*1024*1024||!file.type.startsWith('image/'))throw Error('Image de 12 Mo maximum attendue.');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();await new Promise<void>((ok,no)=>{image.onload=()=>ok();image.onerror=()=>no(Error('Image illisible.'));image.src=url;});
  const w=image.naturalWidth,h=image.naturalHeight;
  if(w!==c.width||h!==c.height||w*h>30000000)throw Error('Dimensions différentes de la calibration ou image trop grande.');
  const blobs:Blob[]=[];
  for(const key of ZONE_KEYS){const [x,y,cw,ch]=pixelZone(c.zones[key],w,h);if(cw<1||ch<1)throw Error('Zone vide.');
   const canvas=document.createElement('canvas'),scale=Math.min(4,Math.max(1,90/ch),1200/Math.max(cw,ch));const pad=12;
   canvas.width=Math.max(1,Math.round(cw*scale))+pad*2;canvas.height=Math.max(1,Math.round(ch*scale))+pad*2;
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas indisponible.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,x,y,cw,ch,pad,pad,canvas.width-pad*2,canvas.height-pad*2);
   blobs.push(await new Promise<Blob>((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('Découpage impossible.')),'image/png')));
  }
  const results=await recognizeScoreImages(blobs,onProgress,true);
  return Object.fromEntries(ZONE_KEYS.map((key,i)=>[key,results[i]!])) as ZoneReadings;
 }finally{URL.revokeObjectURL(url);}
}

/** Synthetic fixture only: never attach this output to a tournament. */
export const BRIDGE_TEST_FIXTURE:BridgeCalibration={width:1000,height:600,names:['NICO','THOMAS'],bestOf:5,startScore:501,zones:{nameA:[650,2000,4550,3150],nameB:[5450,2000,9350,3150],remainingA:[650,3400,4550,5500],remainingB:[5450,3400,9350,5500],legsA:[1900,6500,3300,7750],legsB:[6700,6500,8100,7750]}};
