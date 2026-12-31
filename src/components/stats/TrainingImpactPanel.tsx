import React from 'react';
import { analyzeTrainingImpacts, IMPACT_BEDS } from '../../training/stats/trainingImpactStats';
import type { TrainingDetailedSession } from '../../training/stats/trainingStatsHub';
const colors=['#a5adb8','#27dcff','#c960ef','#56c98a','#ef5656','#d99b3e'];
const labels=['S','D','T','BULL25','BULL50','MISS'];
const pct=(a:number,b:number)=>b?`${(100*a/b).toFixed(1)} %`:'—';
export default function TrainingImpactPanel({groups}:{groups:{key:string;label:string;rows:TrainingDetailedSession[]}[]}){
 const [selection,setSelection]=React.useState('');
 const [tab,setTab]=React.useState<'distribution'|'segments'|'positions'|'history'>('distribution');
 const group=groups.find(g=>g.key===selection)??groups[0];
 const a=React.useMemo(()=>analyzeTrainingImpacts(group?.rows??[]),[group]);
 const card={background:'#151721',border:'1px solid #8cffcb33',borderRadius:14,padding:12,display:'grid',gap:8};
 const tabs=[['distribution','◉','Impacts'],['segments','◎','Segments'],['positions','≡','Volées'],['history','↗','Évolution']] as const;
 const max=Math.max(1,...a.segments.map(s=>s.S+s.D+s.T));
 const point=(i:number,r:number)=>`${110+Math.sin(i*Math.PI/10)*r},${110-Math.cos(i*Math.PI/10)*r}`;
 const order=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
 return <section style={card}><strong style={{color:'#8cffcb'}}>IMPACTS · DARTSETS</strong>
 <select aria-label="Configuration et dartset" value={group?.key??''} onChange={e=>setSelection(e.target.value)}>{groups.length?groups.map(g=><option key={g.key} value={g.key}>{g.label}</option>):<option value="">Aucune séance</option>}</select>
 <div style={{display:'flex',justifyContent:'space-between',flexWrap:'wrap',gap:6}}><span>{a.known}/{a.total} impacts connus</span><b style={{color:'#8cffcb'}}>{pct(a.known,a.total)}</b></div>
 <small>{a.exact} exactes · {a.partial} partielles · {a.missing} sans impacts{a.invalid?` · ${a.invalid} incohérentes`:''}</small>
 <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:4}}>{tabs.map(([id,icon,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)} style={{background:'#10121b',color:tab===id?'#8cffcb':'#a5adb8',border:`1px solid ${tab===id?'#8cffcb88':'#ffffff20'}`,borderRadius:10,padding:'7px 2px',fontSize:11}}><span style={{display:'block',fontSize:19}}>{icon}</span>{label}</button>)}</div>
 {!a.known?<small>Aucun impact exact disponible. Aucun segment n’est déduit des scores.</small>:<>
 {tab==='distribution'&&IMPACT_BEDS.map((bed,i)=><div key={bed}><div style={{display:'flex',justifyContent:'space-between'}}><b style={{color:colors[i]}}>{labels[i]}</b><span>{a.beds[bed]} · {pct(a.beds[bed],a.known)}</span></div><div style={{background:'#292d36',height:6,borderRadius:4}}><div style={{background:colors[i],width:`${100*a.beds[bed]/a.known}%`,height:6,borderRadius:4}}/></div></div>)}
 {tab==='segments'&&<><svg viewBox="0 0 220 220" role="img" aria-label="Radar de fréquence des impacts par segment" style={{width:'100%',maxHeight:260}}>{[25,50,75].map(r=><polygon key={r} points={order.map((_,i)=>point(i,r)).join(' ')} fill="none" stroke="#ffffff24"/>)}{order.map((n,i)=>{const [x,y]=point(i,96).split(',');return <text key={n} x={x} y={y} fill="#cbd3dc" fontSize="10" textAnchor="middle" dominantBaseline="middle">{n}</text>})}<polygon points={order.map((n,i)=>{const s=a.segments[n-1];return point(i,75*((s?.S??0)+(s?.D??0)+(s?.T??0))/max)}).join(' ')} fill="#8cffcb33" stroke="#8cffcb" strokeWidth="2"/></svg><small>Fréquence relative au segment le plus touché, pas taux de réussite sur cible visée.</small><div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:4}}>{a.segments.map(s=><div key={s.segment} style={{fontSize:11,background:'#10121b',padding:5}}><b>{s.segment}</b> · <span style={{color:colors[0]}}>S {s.S}</span> · <span style={{color:colors[1]}}>D {s.D}</span> · <span style={{color:colors[2]}}>T {s.T}</span></div>)}</div></>}
 {tab==='positions'&&<><small>Seulement les séances avec volées entièrement renseignées.</small>{a.positions.map((p,i)=><div key={i} style={{background:'#10121b',padding:8,borderRadius:8}}>Fléchette {i+1} · {p.known} lancers · {p.known?(p.points/p.known).toFixed(1):'—'} pts/fléch. · MISS {pct(p.misses,p.known)}</div>)}</>}
 {tab==='history'&&<><small>12 dernières séances renseignées · taux hors MISS sur impacts connus (pas précision sur objectif).</small>{a.history.filter(h=>h.known>0).slice(-12).reverse().map(h=><div key={h.id} style={{display:'flex',justifyContent:'space-between',gap:6,fontSize:12}}><span>{new Date(h.at).toLocaleDateString()} · {h.known}/{h.total}</span><b>{h.onBoardPct?.toFixed(1)} %</b></div>)}</>}
 </>}<small>Les impacts inconnus ne sont jamais comptés comme MISS. Les comparaisons portent sur la même configuration et le matériel sélectionné.</small></section>
}
