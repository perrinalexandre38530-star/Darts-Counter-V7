import React from 'react';
import { SCAN_METRICS, scanInputs, parseScanInputs, type ScanStatDraft, type ScanStatInputs } from '../../lib/matchConnect/scanStats';
import { PROVIDER_LABELS, type MatchProvider } from '../../lib/matchConnect/normalize';

export default function ScanStatsEditor({draft,inputs,onChange,onProvider,names=['Joueur A','Joueur B'],disabled=false}:{draft:ScanStatDraft;inputs:ScanStatInputs;onChange:(next:ScanStatInputs)=>void;onProvider:(provider:ScanStatDraft['provider'])=>void;names?:[string,string];disabled?:boolean}){
 const count=Object.values(inputs).filter(pair=>pair.some(v=>v.trim())).length;
 return <details className="mss-admin-leg-editor" open={count>0?true:undefined} style={{marginTop:8}}>
  <summary style={{color:'#ef70b5',fontWeight:900,cursor:'pointer'}}>STATISTIQUES DU RAPPORT · {count} indicateur(s)</summary>
  <small>Uniquement les valeurs du match complet. Vérifie les colonnes A/B et l’unité. Vide = inconnu, 0 = zéro déclaré. Ces valeurs ne sont pas cumulées avec les volées MSS.</small>
  <label>Application source<select disabled={disabled} value={draft.provider} onChange={e=>onProvider(e.target.value as MatchProvider|'unknown')}><option value="unknown">Non identifiée / papier</option>{Object.entries(PROVIDER_LABELS).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
  {draft.warnings.map((w,i)=><div key={i} style={{fontSize:11,color:'#ffcf73'}}>{w}</div>)}
  <div style={{display:'grid',gridTemplateColumns:'minmax(0,1.3fr) repeat(2,minmax(0,1fr))',gap:6,alignItems:'center',marginTop:8}}>
    <small>Indicateur</small><small>{names[0]}</small><small>{names[1]}</small>
    {SCAN_METRICS.map(m=><React.Fragment key={m.key}><span style={{fontSize:12}}>{m.label}</span>{([0,1] as const).map(side=><input key={side} aria-label={`${m.label} · ${names[side]}`} style={{minWidth:0,width:'100%',boxSizing:'border-box'}} inputMode={m.decimal?'decimal':'numeric'} disabled={disabled} placeholder="—" value={inputs[m.key]?.[side]??''} onChange={e=>{const pair:[string,string]=[...(inputs[m.key]??['',''])];pair[side]=e.target.value.slice(0,12);onChange({...inputs,[m.key]:pair});}}/>)}</React.Fragment>)}
  </div>
 </details>;
}
export function checkedScanDraft(draft:ScanStatDraft,inputs:ScanStatInputs):ScanStatDraft {return {...draft,rows:parseScanInputs(inputs)};}
export const emptyScanDraft=():ScanStatDraft=>({provider:'unknown',rows:{},warnings:[]});
export const scanDraftInputs=scanInputs;
