import React from 'react';
import type {Tournament,TournamentMatch} from '../../lib/tournaments/types';
import {classificationStages} from '../../lib/tournaments/classificationStages';
import {computePoolStandings} from '../../lib/tournaments/poolStandings';

export default function ClassificationStagesView({tournament,matches,playerName,renderMatch,showStandings=true}:{tournament:Tournament;matches:TournamentMatch[];playerName:(id:string)=>string;renderMatch:(match:TournamentMatch)=>React.ReactNode;showStandings?:boolean}){
 const stages=classificationStages(tournament);
 const [selected,setSelected]=React.useState(''),[group,setGroup]=React.useState(0),[mode,setMode]=React.useState<'standings'|'matches'>(showStandings?'standings':'matches'),[page,setPage]=React.useState(0);
 const active=stages.find(x=>x.s.id===selected)||stages[0];
 if(!active)return <p>Aucune phase de classement.</p>;
 const {s,index}=active;const g=Math.min(group,s.groupAssignments.length-1);const ids=s.groupAssignments[g]||[];
 const rows=matches.filter(m=>m.phase==='classification'&&m.stageIndex===index&&m.groupIndex===g).sort((a,b)=>a.roundIndex-b.roundIndex||a.orderIndex-b.orderIndex);
 const standings=computePoolStandings(ids,rows,s.standingsRules,s.carriedPoints);const size=6;
 const table=showStandings&&mode==='standings';const count=Math.max(1,Math.ceil((table?standings.length:rows.length)/size));const current=Math.min(page,count-1);
 return <div style={{display:'grid',gap:8,minWidth:0}}>
  <div className="mss-comp-tournament-phase-picker" role="group" aria-label="Phase de classement" style={{flexWrap:'wrap'}}>{stages.map(x=><button type="button" key={x.s.id} className={x.s.id===s.id?'active':''} onClick={()=>{setSelected(x.s.id);setGroup(0);setPage(0);}}>{x.s.name}</button>)}</div>
  <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',fontSize:12}}><b>{s.name}</b><span>{s.matchFormat?.bestOf?`BO${s.matchFormat.bestOf} ${s.matchFormat.unit.toUpperCase()}`:''}</span><span>{s.rounds===2?'Aller-retour':'Simple'}</span><span>{rows.filter(m=>m.status==='done').length}/{rows.length} matchs terminés</span></div>
  <div className="mss-comp-tournament-phase-picker" role="group" aria-label="Groupe" style={{flexWrap:'wrap'}}>{s.groupAssignments.map((_,i)=><button type="button" key={i} className={g===i?'active':''} onClick={()=>{setGroup(i);setPage(0);}}>GROUPE {i+1}</button>)}</div>
  {showStandings&&<div className="mss-comp-tournament-phase-picker" role="group" aria-label="Vue de la phase"><button type="button" className={table?'active':''} onClick={()=>{setMode('standings');setPage(0);}}>CLASSEMENT</button><button type="button" className={!table?'active':''} onClick={()=>{setMode('matches');setPage(0);}}>MATCHS</button></div>}
  {table?<div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',textAlign:'center',fontSize:12}}><thead><tr>{['#','Joueur','J','V','D','Diff.','Report','Pts'].map(h=><th key={h} style={{padding:5}}>{h}</th>)}</tr></thead><tbody>{standings.slice(current*size,(current+1)*size).map((r,i)=><tr key={r.id} style={{borderTop:'1px solid rgba(255,255,255,.12)'}}><td>{current*size+i+1}</td><td style={{textAlign:'left',padding:6}}>{playerName(r.id)}</td><td>{r.played}</td><td>{r.wins}</td><td>{r.losses}</td><td>{r.scored-r.conceded}</td><td>{s.carriedPoints?.[r.id]||0}</td><td><b>{Number(r.points.toFixed(2))}</b></td></tr>)}</tbody></table></div>:<div className="mss-comp-match-catalog mss-comp-match-catalog--compact">{rows.slice(current*size,(current+1)*size).map(m=><React.Fragment key={m.id}>{renderMatch(m)}</React.Fragment>)}</div>}
  {count>1&&<div className="mss-comp-match-count">{current+1}/{count}<div><button type="button" disabled={current===0} onClick={()=>setPage(current-1)} aria-label="Page précédente">‹</button><button type="button" disabled={current===count-1} onClick={()=>setPage(current+1)} aria-label="Page suivante">›</button></div></div>}
 </div>;
}
