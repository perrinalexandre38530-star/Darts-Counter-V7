/** Physical intent, independent of the hit. undefined = not qualified;
 * null = explicitly no double; 1..20 or 25 = double sector actually aimed. */
export type X01AimedDouble = number | null;
export function readX01AimedDouble(value: unknown): X01AimedDouble | undefined {
  return value === null ? null : typeof value === 'number' && Number.isInteger(value) && (value >= 1 && value <= 20 || value === 25) ? value : undefined;
}
export function finishingDoubleTarget(remaining:number):number|null {
  return remaining===50?25:remaining>=2&&remaining<=40&&Number.isInteger(remaining/2)?remaining/2:null;
}
export function finishingDoubleIntent(raw:any,target:number,success:boolean):boolean|undefined {
  if(success)return true;
  const aim=readX01AimedDouble(raw?.x01AimedDouble);
  return aim!==undefined ? aim===target : typeof raw?.x01DoubleIntent==='boolean'?raw.x01DoubleIntent:undefined;
}
/** Legacy true is evidence only for the direct finishing sector. Legacy false
 * does NOT establish that no other double was aimed during preparation. */
export function resolveX01DoubleAim(raw:any,remaining:number,confirmedCheckout:boolean,hit:{segment:number;multiplier:number},outMode:string):X01AimedDouble|undefined {
  const target=finishingDoubleTarget(remaining);
  if(confirmedCheckout&&hit.multiplier===2&&hit.segment===target)return target;
  const explicit=readX01AimedDouble(raw?.x01AimedDouble);
  if(explicit!==undefined)return explicit;
  if((outMode==='double'||outMode==='master')&&target!==null&&raw?.x01DoubleIntent===true)return target;
  return undefined;
}
