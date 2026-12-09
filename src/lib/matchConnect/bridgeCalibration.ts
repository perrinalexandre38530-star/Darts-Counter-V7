/** Session-only calibration, normalized to 0..10000 of the captured content. */
export const ZONE_KEYS=['nameA','nameB','remainingA','remainingB','legsA','legsB'] as const;
export type ZoneKey=typeof ZONE_KEYS[number];
export type Zone=[number,number,number,number];
export type CalibrationLayout={width:number;height:number;zones:Record<ZoneKey,Zone>};
export type BridgeCalibration=CalibrationLayout & {names:[string,string];bestOf:number;startScore:number};
export function zoneFromPoints(a:[number,number],b:[number,number]):Zone{
 const clamp=(n:number)=>Math.max(0,Math.min(10000,Math.round(n)));
 return [clamp(Math.min(a[0],b[0])),clamp(Math.min(a[1],b[1])),clamp(Math.max(a[0],b[0])),clamp(Math.max(a[1],b[1]))];
}
const integer=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max;
const key=(n:string)=>n.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/\s+/g,' ');
export function makeCalibration(layout:CalibrationLayout,names:[string,string],bestOf:number,startScore:number):BridgeCalibration{
 if(!integer(layout.width,1,20000)||!integer(layout.height,1,20000))throw Error('Dimensions de capture invalides.');
 const clean=names.map(n=>n.trim()) as [string,string];
 if(clean.some(n=>!n||n.length>120)||key(clean[0])===key(clean[1]))throw Error('Deux noms distincts, exactement tels qu’affichés, sont nécessaires.');
 if(!integer(bestOf,1,99)||bestOf%2!==1||!integer(startScore,101,1501))throw Error('Renseigne le BO et le score de départ avant la calibration.');
 const zones=ZONE_KEYS.map(k=>layout.zones[k]);
 for(const z of zones){if(!Array.isArray(z)||z.length!==4||!z.every(n=>integer(n,0,10000))||z[2]-z[0]<100||z[3]-z[1]<100)throw Error('Délimite les six zones, chacune d’au moins 1 % de largeur et hauteur.');}
 for(let i=0;i<zones.length;i++)for(let j=i+1;j<zones.length;j++){const a=zones[i]!,b=zones[j]!;if(Math.min(a[2],b[2])>Math.max(a[0],b[0])&&Math.min(a[3],b[3])>Math.max(a[1],b[1]))throw Error('Les zones ne doivent pas se chevaucher.');}
 return {...layout,names:clean,bestOf,startScore};
}
