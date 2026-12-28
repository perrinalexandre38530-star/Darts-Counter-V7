import React from 'react';
import {BottomNavIcon} from '../BottomNav';
import {hasNativeMatchBridge,scanBridgeScreenshot} from '../../lib/matchConnect/nativeBridge';
import {addImageReport,buildImageHistoryMatch,draftFromMatch,emptyMatchDraft,emptyPlayer,readImageHistoryCards,REPORT_FIELDS,type MatchDraft,type PlayerDraft} from '../../lib/matchConnect/historyImageImport';
import type {HistoryMatch} from '../../lib/matchConnect/historyBridge';

export default function HistoryImageImportPanel({initial,onReview,onBack}:{initial?:HistoryMatch;onReview:(matches:HistoryMatch[])=>Promise<void>;onBack:()=>void}){
 const [showFields,setShowFields]=React.useState(!!initial||!hasNativeMatchBridge());
 const [draft,setDraft]=React.useState<MatchDraft>(()=>initial?draftFromMatch(initial):emptyMatchDraft());
 const [candidates,setCandidates]=React.useState<HistoryMatch[]>([]),[busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState(''),[raw,setRaw]=React.useState('');
 const mounted=React.useRef(true),lock=React.useRef(false);
 React.useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const change=(patch:Partial<MatchDraft>)=>{setDraft(d=>({...d,...patch}));};
 const player=(i:number,patch:Partial<PlayerDraft>)=>{setDraft(d=>({...d,players:d.players.map((p,j)=>j===i?{...p,...patch}:p)}));};
 const pick=(m:HistoryMatch)=>{if(initial&&m.id!==initial.id){setNotice('Pour enrichir cette partie, conserve sa date et son résultat d’origine.');return;}setDraft(draftFromMatch(m));setShowFields(true);setNotice('Vérifie les champs lus avant de continuer.');};
 function applyText(text:string,lines?:Parameters<typeof readImageHistoryCards>[1]){
  const found=readImageHistoryCards(text,lines);setCandidates(found);setShowFields(found.length<=1||!!initial);
  if(found.length===1&&!initial){setDraft(draftFromMatch(found[0]));setNotice('Une partie détectée. Vérifie la date, les joueurs et les scores.');}
  else setNotice(found.length?found.length+' partie(s) reconnue(s). Sélectionne celle à importer.':'Aucune carte complète reconnue. Recopie les champs visibles ci-dessous ; aucune donnée n’est inventée.');
  
 }
 async function scan(stats=false){
  if(lock.current)return;lock.current=true;setBusy(true);setNotice('');
  try{
   if(stats)buildImageHistoryMatch(draft);
   const result=await scanBridgeScreenshot();if(!mounted.current||result.cancelled)return;
   if(stats){const read=addImageReport(draft,result.text||'',result.lines);setDraft(read.draft);setNotice(read.fields?`${read.fields} statistiques lues. Vérifie-les.${read.conflicts?' Valeurs contradictoires conservées telles quelles.':''}`:'Aucune table complète reconnue. Renseigne seulement les valeurs visibles dans Statistiques.');}
   else applyText(result.text||'',result.lines);
  }catch(e){if(mounted.current)setNotice((e as Error).message||'Lecture indisponible.');}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 async function validate(batch=false){
  if(lock.current)return;lock.current=true;setBusy(true);setNotice('');
  try{if(batch){if(initial||!candidates.length)throw Error('Aucune partie à vérifier.');await onReview(candidates);return;}const m=buildImageHistoryMatch(draft);if(initial&&m.id!==initial.id)throw Error('Le résultat d’origine doit rester identique pour enrichir cette partie.');await onReview([m]);}
  catch(e){if(mounted.current)setNotice((e as Error).message||'Vérification impossible.');}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 return <div className="mss-bridge-tile mss-image-import">
  <button type="button" className="mss-bridge-action" disabled={busy} onClick={onBack}>← Récupérer</button>
  <b>{initial?'Compléter une partie':'Compteur de fléchettes · importer une partie'}</b>
  {!initial&&<><small>Dans Compteur de fléchettes, fais une capture de « Tous les jeux », avec une partie FINISHED entière. Ici, sélectionne-la.</small>
   {hasNativeMatchBridge()&&<button type="button" className="mss-bridge-primary" disabled={busy} onClick={()=>void scan()}><BottomNavIcon name="games" size={20}/> {busy?'Lecture…':'CHOISIR UNE CAPTURE'}</button>}
   <details><summary>Coller le texte reconnu (ou saisir à la main)</summary><textarea value={raw} onChange={e=>setRaw(e.target.value.slice(0,20000))} rows={4} disabled={busy} placeholder="Date, règles, joueurs et résultats…"/><button type="button" className="mss-bridge-action" disabled={busy||!raw.trim()} onClick={()=>applyText(raw)}>Lire le texte</button></details>
   {candidates.length>1&&<div className="mss-image-candidates">{candidates.map(m=><button type="button" key={m.id} disabled={busy} className="mss-bridge-action" onClick={()=>pick(m)}>{m.date} · {m.players.map(p=>p.name).join(' – ')}</button>)}<button type="button" className="mss-bridge-primary" disabled={busy} onClick={()=>void validate(true)}>Vérifier les {candidates.length} parties</button></div>}
   {!showFields&&<button type="button" className="mss-bridge-action" disabled={busy} onClick={()=>setShowFields(true)}>Saisir le résultat à la main</button>}
   </>}
  {showFields&&<><fieldset disabled={busy||!!initial}><legend>Vérifier le résultat</legend>
   <label>Date d’origine<input value={draft.date} onChange={e=>change({date:e.target.value})} placeholder="JJ.MM.AAAA HH:MM"/></label>
   <div className="mss-image-grid"><label>Départ<input inputMode="numeric" value={draft.start} onChange={e=>change({start:e.target.value})}/></label>
   <label>Sortie<select value={draft.out} onChange={e=>change({out:e.target.value})}><option value="Straight Out">Simple</option><option value="Double Out">Double</option><option value="Master Out">Master</option></select></label>
   <label>Sets à gagner<input inputMode="numeric" value={draft.setsToWin} onChange={e=>change({setsToWin:e.target.value})}/></label>
   <label>Legs par set<input inputMode="numeric" value={draft.legsToWin} onChange={e=>change({legsToWin:e.target.value})}/></label></div>
   {draft.players.map((p,i)=><div className="mss-bridge-tile" key={i}><label>Joueur {i+1}<input value={p.name} onChange={e=>player(i,{name:e.target.value})} maxLength={120}/></label>
   <div className="mss-image-scores"><label>Sets<input inputMode="numeric" value={p.sets} onChange={e=>player(i,{sets:e.target.value})}/></label><label>Legs affichés<input inputMode="numeric" value={p.legs} onChange={e=>player(i,{legs:e.target.value})}/></label><label>Reste<input inputMode="numeric" value={p.remaining} onChange={e=>player(i,{remaining:e.target.value})}/></label></div>
   {draft.players.length>2&&<button type="button" className="mss-bridge-action" onClick={()=>change({players:draft.players.filter((_,k)=>k!==i)})}>Retirer</button>}</div>)}
   {draft.players.length<10&&<button type="button" className="mss-bridge-action" onClick={()=>change({players:[...draft.players,emptyPlayer()]})}>+ Joueur</button>}
  </fieldset>
  <details><summary>Statistiques (facultatif)</summary><small>Utilise uniquement le détail de CETTE partie. Laisse vide ce qui n'est pas affiché ; 0 est une valeur réelle.</small>
   {hasNativeMatchBridge()&&<button type="button" className="mss-bridge-action" disabled={busy} onClick={()=>void scan(true)}>Lire une capture de statistiques</button>}
   {draft.players.map((p,i)=><details key={i}><summary>{p.name||'Joueur '+(i+1)}</summary><div className="mss-image-grid">{REPORT_FIELDS.map(([key,label])=><label key={key}>{label}<input disabled={busy} inputMode="decimal" value={p.stats[key]||''} onChange={e=>player(i,{stats:{...p.stats,[key]:e.target.value}})}/></label>)}</div></details>)}
  </details>
  <small>La page suivante permet de vérifier et d’enregistrer uniquement les résultats terminés.</small>
  <button type="button" className="mss-bridge-primary" disabled={busy} onClick={()=>void validate()}>VÉRIFIER LE RÉSULTAT</button></>}
  {notice&&<div role="status" className="mss-bridge-notice">{notice}</div>}
 </div>;
}
