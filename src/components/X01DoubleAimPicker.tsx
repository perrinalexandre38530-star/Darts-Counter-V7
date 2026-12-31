import React from 'react';
import {getDraftAimedDoubles} from '../lib/x01FloatingStats';
import type {X01AimedDouble} from '../lib/x01AimedDouble';
type Row=ReturnType<typeof getDraftAimedDoubles>[number];
const label=(n:number)=>n===25?'BULL':`D${n}`;
const hitLabel=(d:Row['hit'])=>d.segment===0||d.multiplier===0?'MISS':d.segment===25?(d.multiplier===2?'BULL':'½ BULL'):`${['','S','D','T'][d.multiplier]}${d.segment}`;
export default function X01DoubleAimPicker({rows,lang,color,onChange}:{rows:Row[];lang:string;color:string;onChange:(i:number,aim:X01AimedDouble|undefined)=>void}){
  const fr=String(lang).toLowerCase().startsWith('fr');
  if(!rows.length)return null;
  const attempts=rows.filter(r=>typeof r.aim==='number');
  const finish=attempts.filter(r=>r.target===r.aim);
  return <section aria-label={fr?'Doubles réellement visés':'Actual double targets'} style={{display:'grid',gap:7,marginBottom:12}}>
    <strong style={{color}}>{fr?'Doubles réellement visés':'Actual double targets'}</strong>
    {rows.map(r=><div key={r.index} style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)',alignItems:'center',gap:8}}>
      <div style={{fontWeight:800,fontSize:13,minWidth:0}}>
        <span style={{color}}>{r.index+1} · {hitLabel(r.hit)}</span><small style={{display:'block',opacity:.8,fontWeight:600}}>{fr?'Reste':'Left'} {r.before}{r.target!=null?` · ${fr?'Finish':'Checkout'} ${label(r.target)}`:''}</small>
      </div>
      {r.success?<strong style={{color:'#7fe2a9',fontSize:13}}>{label(r.hit.segment)} ✓ {fr?'Finish':'Checkout'}</strong>:<select aria-label={fr?`Double visé, fléchette ${r.index+1}`:`Double aimed, dart ${r.index+1}`} value={r.aim===undefined?'?':r.aim===null?'none':String(r.aim)} onChange={e=>onChange(r.index,e.target.value==='?'?undefined:e.target.value==='none'?null:Number(e.target.value))} style={{width:'100%',padding:'9px 5px',borderRadius:9,border:`1px solid ${r.aim===undefined?'#ffffff30':color}`,background:'#181e27',color:'#fff',fontWeight:800,minWidth:0}}>
        <option value="?">{fr?'Non précisé':'Unknown'}</option>
        <option value="none">{fr?'Aucun double':'No double'}</option>
        {r.target!=null&&<option value={r.target}>{label(r.target)} · FINISH</option>}
        {Array.from({length:20},(_,i)=>i+1).concat(25).filter(n=>n!==r.target).map(n=><option key={n} value={n}>{label(n)} · {fr?'Préparation':'Setup'}</option>)}
      </select>}
    </div>)}
    <div style={{display:'flex',justifyContent:'space-between',gap:6,fontSize:11,color:'#cdd2db',fontWeight:800}}>
      <span>{fr?'Doubles':'Doubles'} {attempts.length}</span><span>{fr?'Finish':'Checkout'} {finish.filter(r=>r.success).length}/{finish.length}</span><span>{fr?'Non précisés':'Unknown'} {rows.filter(r=>r.aim===undefined).length}</span>
    </div>
  </section>;
}
