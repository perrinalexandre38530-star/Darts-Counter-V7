import React from 'react';
import {spiderHistoryRows,summarizeSpiderHistory} from '../stats/spiderHistory';
import SpiderProgressPanel from './SpiderProgressPanel';
import {getDartSetById} from '../lib/dartSetsStore';
import background from '../assets/tickers/spider_players_bg.webp';
export default function SpiderHistoryPanel({records,playerId,english:en}:{records:any[];playerId:string;english:boolean}) {
  const [difficulty,setDifficulty]=React.useState('normal');
  const [out,setOut]=React.useState('straight');
  const [bull,setBull]=React.useState('split');
  const [participant,setParticipant]=React.useState('players');
  const [dartset,setDartset]=React.useState('all');
  const [page,setPage]=React.useState(0);
  const all=React.useMemo(()=>spiderHistoryRows(records,playerId),[records,playerId]);
  const rulesRows=React.useMemo(()=>all.filter(r=>[[difficulty,r.difficulty],[out,r.out],[bull,r.bull],[participant,r.participant]].every(([a,b])=>a==='all'||a===b)),[all,difficulty,out,bull,participant]);
  const rows=React.useMemo(()=>rulesRows.filter(r=>dartset==='all'||r.dartSetId===dartset),[rulesRows,dartset]);
  React.useEffect(()=>setDartset('all'),[playerId]);
  React.useEffect(()=>setPage(0),[playerId,difficulty,out,bull,participant,dartset]);
  const stats=summarizeSpiderHistory(rows);
  const f=(v:number|null,dec=0)=>v===null?'—':v.toLocaleString(en?'en-GB':'fr-FR',{maximumFractionDigits:dec});
  const pct=(v:number|null)=>v===null?'—':`${f(v,1)}%`;
  const label=(fr:string,eng:string)=>en?eng:fr;
  const comparable=[difficulty,out,bull,participant].every(v=>v!=='all'&&v!=='unknown');
  const tiles=(items:[string,string|number][]) => <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(104px,1fr))',gap:7}}>{items.map(([name,value])=><div key={name} style={{padding:9,borderRadius:10,border:'1px solid #d95dfc38',background:'#1c1028'}}><small style={{color:'#d2bddf'}}>{name}</small><div style={{fontWeight:900,fontSize:21,color:'#efc2ff'}}>{value}</div></div>)}</div>;
  const options=(value:string,set:(v:string)=>void,caption:string,entries:[string,string][]) => <label style={{display:'grid',gap:3,fontSize:11,color:'#ddc4e7'}}>{caption}<select aria-label={caption} value={value} onChange={e=>set(e.target.value)} style={{background:'#21152c',color:'#fff',border:'1px solid #a354bf',borderRadius:8,padding:7,minWidth:0}}>{entries.map(([key,text])=><option key={key} value={key}>{text}</option>)}</select></label>;
  const common:[string,string][]=[['all',label('Tous','All')],['unknown',label('Non renseigné','Unknown')]];
  const pages=Math.max(1,Math.ceil(rows.length/5));const current=Math.min(page,pages-1);
  return <section style={{display:'grid',gap:12}}><div style={{borderRadius:12,padding:16,backgroundImage:`linear-gradient(90deg,#130b20ed,#130b2066),url(${background})`,backgroundPosition:'center',backgroundSize:'cover',color:'#fff'}}><strong style={{fontSize:18,color:'#eab5ff'}}>SPIDER · {label('PERFORMANCES','PERFORMANCE')}</strong><div style={{fontSize:12,marginTop:4}}>{all.length} {label('parties enregistrées','recorded games')}</div></div>
  {!playerId?<p>{label('Sélectionne un joueur.','Select a player.')}</p>:<>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(110px,1fr))',gap:7}}>{options(difficulty,setDifficulty,label('Difficulté','Difficulty'),[['normal','Normal'],['hard','Hard'],...common])}{options(out,setOut,label('Sortie','Finish'),[['straight','Straight'],['double','Double'],['master','Master'],...common])}{options(bull,setBull,'BULL',[['split','25 / 50'],['full','50 / 50'],...common])}{options(participant,setParticipant,label('Participants','Participants'),[['players',label('Joueurs','Players')],['teams',label('Équipes','Teams')],...common])}</div>
  {options(dartset,setDartset,label('Dartset','Dartset'),[['all',label('Tous','All')],...Array.from(new Set(all.map(r=>r.dartSetId))).filter(id=>id!=='all').map((id):[string,string]=>[id,id?(getDartSetById(id)?.name||id):label('Non renseigné','Unknown')])])}
  {!rows.length?<p>{label('Aucune partie pour ces filtres. Choisis « Tous » pour élargir la recherche.','No games for these filters. Choose All to broaden the search.')}</p>:<>
  {tiles([[label('Parties','Games'),stats.games],[label('Victoires','Wins'),stats.wins],[label('Égalités','Ties'),stats.ties],[label('Araignées','Spiders'),stats.cleared],['CLEAR',stats.clearGames],[label('Score moyen','Average score'),f(stats.avgScore,1)],[label('Volées réussies','Successful visits'),pct(stats.successRate)],[label('Fléchettes','Darts'),stats.darts],[label('Volées','Visits'),stats.visits],['BUST',stats.busts],['BULL 25 / 50',`${stats.bulls} / ${stats.dbulls}`],['D / T',`${stats.doubles} / ${stats.triples}`]])}
  {stats.knownGames<stats.games&&<small>{label('Réussite calculée uniquement sur les parties disposant de cette donnée.','Success rate uses only games with available visit data.')}</small>}
  <strong style={{color:'#eab5ff'}}>{label('RECORDS PERSONNELS','PERSONAL BESTS')}</strong>
  {comparable?tiles([[label('Meilleur score','Best score'),f(stats.bestScore)],[label('Meilleur combo','Best combo'),`×${f(stats.bestCombo)}`],[label('Meilleur bonus CLEAR','Best CLEAR bonus'),f(stats.bestClearBonus)],[label('Araignées / partie','Spiders / game'),f(stats.bestCleared)],[label('CLEAR le plus rapide (tours)','Fastest CLEAR (rounds)'),f(stats.fastestClear)],[label('Meilleure volée hors CLEAR','Best visit excluding CLEAR'),f(stats.bestVisit)]]):<small>{label('Sélectionne une configuration précise pour comparer les records.','Select a specific configuration to compare personal bests.')}</small>}
  <SpiderProgressPanel rows={rows} comparisonRows={rulesRows} comparable={comparable} english={en}/>
  <strong style={{color:'#eab5ff'}}>{label('DERNIÈRES PERFORMANCES','RECENT PERFORMANCE')}</strong>
  <div style={{display:'grid',gap:6}}>{rows.slice(current*5,current*5+5).map((r,i)=><div key={`${r.id}-${i}`} style={{display:'grid',gridTemplateColumns:'1fr auto',gap:4,alignItems:'center',background:'#1c1028',borderRadius:9,padding:8,color:'#e7d7ef'}}><div><small>{r.date?new Date(r.date).toLocaleDateString(en?'en-GB':'fr-FR'):'—'} · {r.difficulty} / {r.out}</small><div style={{fontSize:12}}>{r.cleared}/8 · {r.rounds} {label('tours','rounds')} · ×{r.bestCombo}{r.tied?' · =':r.win?' · ✓':''}</div></div><b style={{color:'#efc2ff'}}>{f(r.score)} PTS</b></div>)}</div>
  {pages>1&&<div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><button aria-label={label('Précédent','Previous')} disabled={current===0} onClick={()=>setPage(current-1)}>‹</button><small>{current+1}/{pages}</small><button aria-label={label('Suivant','Next')} disabled={current===pages-1} onClick={()=>setPage(current+1)}>›</button></div>}
  </>}</> }</section>;
}
