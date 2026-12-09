import React from 'react';
import {getSpectatorPublishKey} from '../../lib/tournaments/publicSpectator';
import {PROVIDER_LABELS,type MatchProvider} from '../../lib/matchConnect/normalize';
import {validateLiveDraft,type LiveEntry,type LiveDraft} from '../../lib/matchConnect/live';
type Props={publicId:string;matchId:string;playerIds:[string,string];names:[string,string];bestOf:number;disabled:boolean;onChange:(entry:LiveEntry)=>void};
export default function LiveMatchPanel({publicId,matchId,playerIds,names,bestOf,disabled,onChange}:Props){
 const [revision,setRevision]=React.useState<number|null>(null),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(''),[entry,setEntry]=React.useState<LiveEntry|null>(null);
 const [provider,setProvider]=React.useState<MatchProvider>('dartcounter'),[start,setStart]=React.useState('501'),[legs,setLegs]=React.useState(['0','0']),[remaining,setRemaining]=React.useState(['','']),[visits,setVisits]=React.useState(['','']),[active,setActive]=React.useState<''|'a'|'b'>('');
 const key=getSpectatorPublishKey(publicId),path=`/api/public-competitions/${encodeURIComponent(publicId)}/live`;
 const alive=React.useRef(true);React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 function hydrate(row:LiveEntry){setProvider(row.provider);setStart(String(row.startScore));setLegs(row.legs.map(String));setRemaining(row.remaining?.map(String)||['','']);setVisits(row.lastVisit.map(v=>v==null?'':String(v)));setActive(row.active||'');}
 function change(set:React.Dispatch<React.SetStateAction<string[]>>,i:number,v:string){set(prev=>prev.map((x,j)=>j===i?v:x));}
 async function run(action:'state'|'publish'|'stop'){
  if(disabled||busy||!key||(action!=='state'&&revision===null))return;setBusy(true);setError('');
  try{
   let draft:LiveDraft|undefined;
   if(action==='publish'){
    if(!start.trim()||legs.some(x=>!x.trim())||remaining.some(x=>!x.trim())&&remaining.some(x=>!!x.trim()))throw Error('Renseigne le départ, les deux scores en legs et, si disponibles, les deux scores restants.');
    draft=validateLiveDraft({provider,bestOf,startScore:Number(start),legs:legs.map(Number),remaining:remaining.every(x=>!x.trim())?null:remaining.map(Number),lastVisit:visits.map(x=>x.trim()?Number(x):null),active:active||null});
   }
   const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-competition-publish-key':key},body:JSON.stringify({action,matchId,playerIds,expectedRevision:revision,draft}),cache:'no-store'});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'LIVE indisponible.');
   if(!alive.current)return;setRevision(d.revision);setEntry(d.entry||null);if(d.entry){if(action==='state')hydrate(d.entry);onChange(d.entry);}setError(action==='publish'?'Score provisoire publié.':action==='stop'?'Relais arrêté.':'');
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'LIVE indisponible.');}finally{if(alive.current)setBusy(false);}
 }
 if(!key||window.location.protocol!=='https:')return <small>LIVE : publie le tournoi dans SPECTATEUR et utilise la version web HTTPS avec la clé organisateur.</small>;
 const ended=legs.some(x=>Number(x)===Math.ceil(bestOf/2));
 return <section className="mss-admin-leg-editor" style={{marginTop:8}}>
  <div className="mss-admin-leg-head"><div><b style={{color:'#4fb4ff'}}>MATCH CONNECT LIVE · RELAIS MANUEL</b><small>BO{bestOf} legs · affichage public provisoire, sans effet sur les classements. Les joueurs peuvent publier via leurs QR privés.</small></div></div>
  <button type="button" disabled={disabled||busy} onClick={()=>void run('state')}>ACTUALISER LE LIVE</button>
  {revision!==null?<>{entry?<small>Relais actuel : {entry.relay==='guest-a'?names[0]:entry.relay==='guest-b'?names[1]:'Organisateur'}{entry.state==='stopped'?' · arrêté':''}. Publier ici reprend la main.</small>:null}<label>Application utilisée<select value={provider} disabled={busy||disabled} onChange={e=>setProvider(e.target.value as MatchProvider)}>{Object.entries(PROVIDER_LABELS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label>Score de départ<input type="number" min="101" max="1501" value={start} onChange={e=>setStart(e.target.value)} disabled={busy||disabled}/></label>
  <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>{names.map((name,i)=><div key={i}><b>{name}</b><label>Legs gagnés<input type="number" min="0" max={Math.ceil(bestOf/2)} value={legs[i]} onChange={e=>change(setLegs,i,e.target.value)} disabled={busy||disabled}/></label><label>Restant (facultatif)<input type="number" min="1" max={Number(start)||1501} value={remaining[i]} onChange={e=>change(setRemaining,i,e.target.value)} disabled={busy||disabled||ended}/></label><label>Dernière volée<input type="number" min="0" max="180" value={visits[i]} onChange={e=>change(setVisits,i,e.target.value)} disabled={busy||disabled}/></label></div>)}</div>
  <label>Joueur actif<select value={active} onChange={e=>setActive(e.target.value as ''|'a'|'b')} disabled={busy||disabled||ended}><option value="">Non renseigné</option><option value="a">{names[0]}</option><option value="b">{names[1]}</option></select></label>
  {ended?<button type="button" disabled={busy||disabled} onClick={()=>{setRemaining(['','']);setActive('');}}>EFFACER LE RESTANT ET LE JOUEUR ACTIF</button>:null}
  <div style={{display:'flex',gap:6,flexWrap:'wrap'}}><button type="button" className="mss-admin-primary" disabled={disabled||busy} onClick={()=>void run('publish')}>{ended?'PUBLIER · À VALIDER':'PUBLIER LE SCORE LIVE'}</button>{entry&&entry.state!=='stopped'?<button type="button" disabled={busy||disabled} onClick={()=>void run('stop')}>ARRÊTER LE LIVE</button>:null}</div>
  <small>Le score disparaît après 15 minutes sans mise à jour. Pour valider le match, utilise le formulaire Résultat.</small></>:null}
  {error?<div role="status" style={{fontSize:12,marginTop:5}}>{error}</div>:null}
 </section>;
}
