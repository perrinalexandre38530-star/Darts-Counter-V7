import React from 'react';
import {spiderProgress,spiderDartsetGroups,type SpiderHistoryRow} from '../stats/spiderHistory';
import {getDartSetById} from '../lib/dartSetsStore';
export default function SpiderProgressPanel({rows,comparisonRows,comparable,english:en}:{rows:SpiderHistoryRow[];comparisonRows:SpiderHistoryRow[];comparable:boolean;english:boolean}) {
  const [size,setSize]=React.useState(10);
  const [metric,setMetric]=React.useState<'score'|'cleared'|'success'>('score');
  const [page,setPage]=React.useState(0);
  const tr=(fr:string,eng:string)=>en?eng:fr;
  const fmt=(n:number|null)=>n===null?'—':n.toLocaleString(en?'en-GB':'fr-FR',{maximumFractionDigits:1});
  const {points,recent,previous}=spiderProgress(rows,size);
  const groups=spiderDartsetGroups(comparisonRows);
  const pages=Math.max(1,Math.ceil(groups.length/4)), current=Math.min(page,pages-1);
  const values=points.map(r=>metric==='score'?r.score:metric==='cleared'?r.cleared:r.successVisits!==null&&r.visits>0?100*r.successVisits/r.visits:null);
  const max=metric==='cleared'?8:metric==='success'?100:Math.max(1,...values.map(v=>v??0));
  const x=(i:number)=>34+(points.length===1?138:i*276/Math.max(1,points.length-1));
  const y=(v:number)=>116-96*v/max;
  const box={background:'#1c1028',border:'1px solid #d95dfc38',borderRadius:10,padding:10};
  const average=metric==='score'?'avgScore':metric==='success'?'successRate':null;
  const get=(s:typeof recent)=>average?s[average]:s.games?s.cleared/s.games:null;
  const a=get(recent),b=get(previous),delta=a!==null&&b!==null?a-b:null;
  if(!comparable)return <small>{tr('Progression et comparaison dartsets : sélectionne une configuration précise.','Progress and dartset comparison: select a specific configuration.')}</small>;
  return <section style={{display:'grid',gap:8,minWidth:0}}>
    <strong style={{color:'#eab5ff'}}>{tr('ÉVOLUTION','PROGRESSION')}</strong>
    <div style={box}>
      <div style={{display:'flex',gap:6,flexWrap:'wrap',justifyContent:'space-between'}}>
        <select aria-label={tr('Indicateur','Metric')} value={metric} onChange={e=>setMetric(e.target.value as typeof metric)}><option value="score">Score</option><option value="cleared">{tr('Araignées','Spiders')}</option><option value="success">{tr('Réussite (%)','Success (%)')}</option></select>
        <select aria-label={tr('Nombre de parties','Number of games')} value={size} onChange={e=>setSize(Number(e.target.value))}>{[5,10,20,30].map(n=><option key={n} value={n}>{n} {tr('parties','games')}</option>)}</select>
      </div>
      {values.some(v=>v!==null)?<svg role="img" aria-label={tr('Progression chronologique','Chronological progress')} viewBox="0 0 328 142" style={{width:'100%',maxHeight:230}}>
        {[0,.5,1].map(t=><g key={t}><line x1="34" x2="310" y1={y(max*t)} y2={y(max*t)} stroke="#a354bf55"/><text x="30" y={y(max*t)+3} textAnchor="end" fontSize="9" fill="#d2bddf">{Math.round(max*t)}</text></g>)}
        {values.map((v,i)=>v!==null&&i>0&&values[i-1]!==null?<line key={i} x1={x(i-1)} y1={y(values[i-1]!)} x2={x(i)} y2={y(v)} stroke="#eab5ff" strokeWidth="2"/>:null)}
        {values.map((v,i)=>v!==null?<circle key={i} cx={x(i)} cy={y(v)} r="3" fill="#ffcb76"><title>{new Date(points[i].date).toLocaleDateString(en?'en-GB':'fr-FR')}: {fmt(v)}</title></circle>:null)}
        <text x="34" y="134" fontSize="9" fill="#d2bddf">{new Date(points[0].date).toLocaleDateString(en?'en-GB':'fr-FR')}</text><text x="310" y="134" textAnchor="end" fontSize="9" fill="#d2bddf">{new Date(points[points.length-1].date).toLocaleDateString(en?'en-GB':'fr-FR')}</text>
      </svg>:<p>{tr('Pas de données datées disponibles pour cet indicateur.','No dated data available for this metric.')}</p>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:6}}>{[[tr('Récent','Recent')+` (${recent.games})`,fmt(a)],[tr('Précédent','Previous')+` (${previous.games})`,fmt(b)],[tr('Écart','Change'),delta===null?'—':`${delta>0?'+':''}${fmt(delta)}${metric==='success'?' pp':''}`]].map(([label,value])=><div key={label}><small>{label}</small><div style={{color:'#efc2ff',fontWeight:900}}>{value}</div></div>)}</div>
      <small>{tr('Fenêtres successives sans chevauchement. Les parties sans date sont exclues.','Non-overlapping windows. Undated games are excluded.')}</small>
    </div>
    <strong style={{color:'#eab5ff'}}>{tr('COMPARAISON PAR DARTSET','DARTSET COMPARISON')}</strong>
    {groups.slice(current*4,current*4+4).map(g=><div key={g.id} style={box}><strong>{g.id?(getDartSetById(g.id)?.name||g.id):tr('Non renseigné','Unknown')}</strong><div style={{display:'flex',flexWrap:'wrap',gap:10,fontSize:12}}><span>{g.games} {tr('parties','games')}</span><span>{tr('Score moyen','Avg score')}: {fmt(g.avgScore)}</span><span>{tr('Record','Best')}: {fmt(g.bestScore)}</span><span>CLEAR: {g.clearGames}/{g.games}</span><span>{tr('Réussite','Success')}: {fmt(g.successRate)}{g.successRate===null?'':'%'}</span></div></div>)}
    {pages>1&&<div style={{display:'flex',justifyContent:'space-between'}}><button disabled={current===0} onClick={()=>setPage(current-1)} aria-label={tr('Précédent','Previous')}>‹</button>{current+1}/{pages}<button disabled={current===pages-1} onClick={()=>setPage(current+1)} aria-label={tr('Suivant','Next')}>›</button></div>}
    <small>{tr('Les dartsets non renseignés restent séparés. Les écarts ne prouvent pas un effet du matériel.','Unknown dartsets remain separate. Differences do not establish an equipment effect.')}</small>
  </section>;
}
