import * as React from 'react';
import {SECTOR_KEYS} from '../../lib/matchConnect/historyBridge';
/** Compact local chart; an unknown sector is shown as a dash, never filled with zero. */
export default function HistorySectorChart({hits,coverage,total}:{hits:Record<string,number>;coverage?:Record<string,number>;total?:number}){
 const [tab,setTab]=React.useState<'S'|'D'|'T'|'B'>(()=>{for(const prefix of ['S','D','T'] as const)if(Object.keys(hits).some(k=>k.startsWith(prefix)))return prefix;return Object.keys(hits).length?'B':'S';});
 const count=SECTOR_KEYS.filter(k=>Number.isInteger(hits[k])).length;
 if(!count)return null;
 const keys=tab==='B'?['0','25','50']:SECTOR_KEYS.filter(k=>k.startsWith(tab));
 const max=Math.max(1,...keys.map(k=>hits[k]??0));
 return <div className="mss-sector-chart"><b>Impacts par secteur</b><small>{coverage?`${total??0} partie(s) · total des valeurs documentées`:`${count}/${SECTOR_KEYS.length} secteurs documentés · lecture graphique`}</small><div className="mss-sector-tabs">{([['S','Simples'],['D','Doubles'],['T','Triples'],['B','Autres']] as const).map(([v,label])=><button type="button" key={v} aria-pressed={tab===v} onClick={()=>setTab(v)}>{label}</button>)}</div><div className="mss-sector-grid">{keys.map(k=>{const n=hits[k];return <div key={k} className="mss-sector-cell" aria-label={`${k}: ${n===undefined?'non lu':n}${coverage&&n!==undefined?` sur ${coverage[k]} partie(s)`:''}`} title={coverage&&n!==undefined?`${coverage[k]} partie(s) documentée(s)`:undefined}><small>{k}</small><b>{n===undefined?'—':n}</b><span style={{width:n===undefined?'0%':`${100*n/max}%`}}/></div>;})}</div><small>— = non lu.{coverage?' Les totaux ne couvrent que les parties documentées.':''}</small></div>;
}
