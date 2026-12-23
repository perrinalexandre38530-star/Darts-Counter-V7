import React from 'react';
import {withIsolatedBridgeHistory} from '../../lib/matchConnect/historyBridgeStore';
import {HISTORY_CHAIN_STEPS,runHistoryChainValidation,type HistoryChainStep} from '../../lib/matchConnect/historyChainValidation';
export default function HistoryChainValidationPanel({disabled}:{disabled:boolean}){
 const [steps,setSteps]=React.useState<HistoryChainStep[]>([]),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(''),[completed,setCompleted]=React.useState(false);
 const lock=React.useRef(false),active=React.useRef(true);
 React.useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 async function run(){
  if(disabled||lock.current)return;
  lock.current=true;setBusy(true);setSteps([]);setError('');setCompleted(false);
  try{
   const result=await withIsolatedBridgeHistory(store=>runHistoryChainValidation(store,step=>{if(active.current)setSteps(old=>[...old,step]);}));
   if(active.current)setCompleted(result.length===HISTORY_CHAIN_STEPS.length&&result.every(s=>s.ok));
  }catch{if(active.current)setError('Base de test indisponible ou nettoyage impossible. Aucune archive personnelle n’a été modifiée.');}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 return <div className="mss-bridge-tile">
  <small>Partie témoin anonymisée, base IndexedDB temporaire. Aucun accès à tes parties, aucun envoi cloud. Impacts de test simulés.</small>
  <button type="button" className="mss-bridge-primary" disabled={disabled||busy} onClick={()=>void run()}>{busy?'TEST EN COURS…':'TESTER LA PASSERELLE'}</button>
  {steps.length>0&&<div role="status"><b>{steps.filter(s=>s.ok).length}/{HISTORY_CHAIN_STEPS.length} contrôles réussis</b>{steps.map(s=><small key={s.label} style={{display:'block'}}>{s.ok?'✓':'✗'} {s.label}</small>)}</div>}
  {completed&&<small role="status">Chaîne locale validée et base de test supprimée. Le scan Android réel reste à vérifier.</small>}
  {!busy&&!completed&&steps.some(s=>!s.ok)&&<small role="alert">Test interrompu au premier écart. Relance le test ou transmets l’étape en échec.</small>}
  {error&&<small role="alert">{error}</small>}
 </div>;
}
