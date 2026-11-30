import React from 'react';
import { analyzeClockSequence, type ClockMode } from '../stats/trainingCheckoutClock';
import './trainingSectorSummary.css';
export default function TrainingSectorSummary({mode,labels,expected}:{mode:ClockMode;labels:readonly string[];expected:{darts:number;hits:number;targets:number}}){
 const analysis=React.useMemo(()=>analyzeClockSequence(mode,labels,expected),[mode,labels,expected.darts,expected.hits,expected.targets]);
 const [page,setPage]=React.useState(0);
 const rows=analysis?.rows||[],pages=Math.max(1,Math.ceil(rows.length/5)),p=Math.min(page,pages-1);
 return <section className="mssSectorP21"><h3>PRÉCISION PAR CIBLE</h3>{!analysis||!rows.length?<p>{!analysis?'Historique incomplet ou incohérent · non mesuré':'Aucune cible mesurée'}</p>:<><div className="mssSectorRowsP21">{rows.slice(p*5,p*5+5).map(row=><div key={row.label} className="mssSectorRowP21"><b>{row.label}</b><div><div className="mssSectorBarP21"><span style={{width:`${100*row.hits/row.attempts}%`}}/></div><small>{row.hits}/{row.attempts} fléchettes</small></div><strong>{Math.round(100*row.hits/row.attempts)}%</strong></div>)}</div>{pages>1&&<nav><button type="button" disabled={p===0} onClick={()=>setPage(p-1)}>‹</button><span>{p+1}/{pages}</span><button type="button" disabled={p+1>=pages} onClick={()=>setPage(p+1)}>›</button></nav>}</>}</section>;
}
