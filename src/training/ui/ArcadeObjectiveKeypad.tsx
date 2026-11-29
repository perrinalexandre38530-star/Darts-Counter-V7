import React from 'react';
import type { ArcadeZone } from '../../lib/challengeArcadeEngine';
import type { ArcadeInputKey } from '../../lib/challengeArcadeInput';
import { MSS_HIT } from '../../lib/mssVisualCharter';

const labels: Record<ArcadeZone,string> = {G:'GRAND SIMPLE',P:'PETIT SIMPLE',D:'DOUBLE',T:'TRIPLE',BULL:'BULL 25',DBULL:'BULL 50',MISS:'MISS'};
const colors: Record<ArcadeZone,string> = {G:MSS_HIT.simple,P:MSS_HIT.simple,D:MSS_HIT.double,T:MSS_HIT.triple,BULL:MSS_HIT.bull,DBULL:MSS_HIT.dbull,MISS:MSS_HIT.miss};
export default function ArcadeObjectiveKeypad({keys,disabled,onHit,onExact}:{keys:ArcadeInputKey[];disabled:boolean;onHit:(zone:ArcadeZone,segment:number|null)=>void;onExact:()=>void}) {
  const [selected,setSelected]=React.useState<ArcadeZone>('G');
  const numbered=keys.filter(k=>k.segment!==null);
  const zones=Array.from(new Set(numbered.map(k=>k.zone)));
  const grouped=numbered.length>20;
  const selectedZone=zones.includes(selected)?selected:zones[0];
  const visible=grouped?keys.filter(k=>k.segment===null||k.zone===selectedZone):keys;
  const columns=visible.length<=2?visible.length||1:visible.length<=4?2:visible.length<=9?3:5;
  return <div className="ca-adaptive-input">
    {grouped&&zones.length>1&&<div className="ca-adaptive-zones" role="group" aria-label="Zone de l’impact">{zones.map(z=><button key={z} type="button" disabled={disabled} aria-pressed={z===selectedZone} style={{'--hit':colors[z]} as React.CSSProperties} onClick={()=>setSelected(z)}>{labels[z]}</button>)}</div>}
    <div className="ca-adaptive-keys" style={{gridTemplateColumns:`repeat(${columns},minmax(0,1fr))`}}>
      {visible.map(k=><button type="button" key={`${k.zone}:${k.segment}`} disabled={disabled} data-zone={k.zone} style={{'--hit':colors[k.zone]} as React.CSSProperties} onClick={()=>onHit(k.zone,k.segment)}>{k.segment===null?labels[k.zone]:`${k.zone}${k.segment}`}</button>)}
    </div>
    {!!keys.length&&<button className="ca-exact-toggle" type="button" disabled={disabled} onClick={onExact}>Autre impact · saisie exacte</button>}
  </div>;
}
