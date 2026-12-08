import React from 'react';
import type {Tournament,TournamentMatch} from '../../lib/tournaments/types';
import {classificationStages,sourceRankings} from '../../lib/tournaments/classificationStages';
import {rebuildClassificationStructure,deleteClassificationStage} from '../../lib/tournaments/classificationStructure';
type Props={initialIndex?:number;tournament:Tournament;matches:TournamentMatch[];allowed:boolean;busy:boolean;onCreate:(task:()=>{tournament:Tournament;matches:TournamentMatch[]})=>void};
export default function ClassificationStructureEditor(props:Props){
 const [index,setIndex]=React.useState(props.initialIndex??-1);React.useEffect(()=>setIndex(props.initialIndex??-1),[props.initialIndex]);const stages=classificationStages(props.tournament);const current=stages.find(x=>x.index===index);
 return <details open><summary>CONFIGURATEUR — GROUPES ET CALENDRIER</summary><label>Phase <select value={index} onChange={e=>setIndex(Number(e.target.value))}><option value={-1}>{stages.length?"Choisir une phase":"Aucune phase générée"}</option>{stages.map(({s,index})=><option key={s.id} value={index}>{s.name}</option>)}</select></label>{current&&<Editor key={`${current.s.id}:${props.tournament.updatedAt}`} {...props} index={index} stage={current.s}/>}</details>;
}
function Editor({tournament,matches,allowed,busy,onCreate,index,stage}:Props&{index:number;stage:ReturnType<typeof classificationStages>[number]['s']}){
 const [groups,setGroups]=React.useState(()=>stage.groupAssignments.map(g=>[...g]));const [rounds,setRounds]=React.useState<1|2>(stage.rounds===2?2:1);const [page,setPage]=React.useState(0);
 const player=(id:string)=>tournament.players.find(p=>p.id===id)?.name||id;
 let available:string[]=[];try{available=[...new Set(sourceRankings(tournament,matches,stage.sourceStageIndex).flat().map(r=>r.id))];}catch{}
 const assigned=groups.flat();let preview:ReturnType<typeof rebuildClassificationStructure>|undefined,error='';try{preview=rebuildClassificationStructure(tournament,matches,index,groups,rounds);}catch(e){error=e instanceof Error?e.message:String(e);}
 const move=(id:string,target:number)=>setGroups(old=>old.map((g,i)=>i===target?[...g.filter(x=>x!==id),id]:g.filter(x=>x!==id)));
 return <fieldset disabled={!allowed||busy} style={{display:'grid',gap:8,border:0,padding:0}}><p>Déplace, ajoute ou retire les joueurs. Les rencontres commencées restent protégées.</p><div style={{display:'flex',flexWrap:'wrap',gap:6}}>{groups.map((_,i)=><button type="button" key={i} aria-pressed={page===i} onClick={()=>setPage(i)}>Groupe {i+1}</button>)}<button type="button" onClick={()=>{setPage(groups.length);setGroups([...groups,[]]);}}>＋ Groupe</button></div>
 <label>Confrontations <select value={rounds} onChange={e=>setRounds(Number(e.target.value) as 1|2)}><option value={1}>Simple</option><option value={2}>Aller-retour</option></select></label>
 {(groups[page]||[]).map(id=><div key={id} style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}}><span>{player(id)}</span><select aria-label={`Déplacer ${player(id)}`} value={page} onChange={e=>move(id,Number(e.target.value))}>{groups.map((_,i)=><option key={i} value={i}>Groupe {i+1}</option>)}<option value={-1}>Retirer</option></select></div>)}
 <select aria-label="Ajouter un participant" value="" onChange={e=>{if(e.target.value)move(e.target.value,page);}}><option value="">＋ Ajouter un participant</option>{available.filter(id=>!assigned.includes(id)).map(id=><option key={id} value={id}>{player(id)}</option>)}</select>
 <button type="button" disabled={groups.length===1||!!groups[page]?.length} onClick={()=>{setGroups(groups.filter((_,i)=>i!==page));setPage(Math.max(0,page-1));}}>Supprimer le groupe vide</button>
 {error?<p role="alert">{error}</p>:<div><b>APERÇU</b><p>{assigned.length} joueurs · {groups.length} groupes · {preview?.kept} rencontres conservées · {preview?.removed} retirées · {preview?.added} ajoutées.</p></div>}
 <button type="button" disabled={!preview} onClick={()=>{if(window.confirm('Appliquer la structure et reconstruire le calendrier ? Les résultats protégés sont conservés.'))onCreate(()=>rebuildClassificationStructure(tournament,matches,index,groups,rounds));}}>APPLIQUER LE CALENDRIER</button>
 <button type="button" onClick={()=>{if(window.confirm('Supprimer cette phase non jouée et ses rencontres ?'))onCreate(()=>deleteClassificationStage(tournament,matches,index));}}>SUPPRIMER LA PHASE</button></fieldset>;
}
