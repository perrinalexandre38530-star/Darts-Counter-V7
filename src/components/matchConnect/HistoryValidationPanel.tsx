import React from 'react';
import {listBridgePartitions} from '../../lib/matchConnect/historyBridgeStore';
import {captureHistoryValidation,historyValidationReport,summarizeHistoryDriver,type HistoryValidation} from '../../lib/matchConnect/historyValidation';
import type {BridgeProfile} from '../../lib/matchConnect/historyProfileLinks';
type Driver=Parameters<typeof summarizeHistoryDriver>[0];
type Props={scope:string;profiles:BridgeProfile[];supported:boolean;installed:boolean|null;readDriver?:()=>Promise<Parameters<typeof summarizeHistoryDriver>[0]>;baseline:HistoryValidation|null;onBaseline:(value:HistoryValidation|null)=>void;disabled:boolean};
export default function HistoryValidationPanel({scope,profiles,supported,installed,readDriver,baseline,onBaseline,disabled}:Props){
 const [current,setCurrent]=React.useState<HistoryValidation|null>(null),[busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState('');
 const active=React.useRef(true),lock=React.useRef(false);React.useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 async function measure(asBaseline=false){if(lock.current||disabled)return;lock.current=true;setBusy(true);setNotice('');try{
  const [owner,profile]=JSON.parse(scope) as [string,string];
  const parts=await listBridgePartitions(owner==='local'?null:owner,profile);
  let driver:Driver=null;try{if(readDriver)driver=await readDriver();}catch{/* Unavailable is distinct from an empty scan. */}
  const next=captureHistoryValidation(parts,scope,profiles,profile,summarizeHistoryDriver(driver,installed,supported));
  if(active.current){setCurrent(next);if(asBaseline)onBaseline(next);}
 }catch{if(active.current)setNotice('Contrôle local indisponible. Réessaie sans modifier tes parties.');}finally{lock.current=false;if(active.current)setBusy(false);}}
 const report=current?historyValidationReport(current,baseline):null;
 function exportReport(){if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='mss-history-validation-h13.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
 return <div className="mss-bridge-tile"><small>Contrôle en lecture seule : pilote, archive du compte et profil actif. Aucune synchronisation déclenchée.</small>
 <div className="mss-bridge-choice"><button type="button" disabled={busy||disabled} onClick={()=>void measure(true)}>Point de départ</button><button type="button" disabled={busy||disabled} onClick={()=>void measure()}>Contrôler maintenant</button></div>
 {baseline&&<small>Point de départ : {baseline.summary.archive.unique} partie(s). Conservé tant que Match Connect reste ouvert.</small>}
 {busy&&<small role="status">Contrôle en cours…</small>}{notice&&<small role="alert">{notice}</small>}
 {report&&<><div className="mss-bridge-kpis">{[['Parties uniques',report.current.archive.unique],['Stats complètes',report.current.archive.statsComplete],['Impacts complets',report.current.archive.impactsComplete]].map(([label,v])=><div key={label}><strong>{v}</strong><small>{label}</small></div>)}</div>
 <small>{report.current.archive.activeCopies} dans l’archive active · {report.current.archive.duplicates} copies dédupliquées · {report.current.archive.unlinked} joueurs non associés · {report.current.archive.localConflicts} conflits.</small>
 {report.current.archive.invalid>0&&<small role="alert">{report.current.archive.invalid} rapport(s) invalides détectés, non modifiés.</small>}
 <small>Profil actif : {report.current.profile.available?`${report.current.profile.played} parties reconnues · ${report.current.profile.avgMatches} moyennes · ${report.current.profile.sectorReports} rapports d’impacts`:'profil local indisponible'}</small>
 <small>Pilote : {report.current.driver.statusAvailable?`${report.current.driver.revision??'version inconnue'} / ${report.current.driver.patch??'patch inconnu'} · ${report.current.driver.reports??'—'} rapport(s) · ${report.current.driver.failures??'—'} anomalie(s)`:'état indisponible'}</small>
 {report.comparison&&<small role="status">Depuis le départ : +{report.comparison.newMatches} nouvelle(s), {report.comparison.missingMatches} disparue(s), {report.comparison.statsCompleteDelta>=0?'+':''}{report.comparison.statsCompleteDelta} rapports complets · {report.comparison.elapsedSeconds} s écoulées.</small>}
 <button type="button" className="mss-bridge-action" onClick={exportReport}>Exporter le diagnostic H13</button><small>Le JSON contient uniquement des totaux, sans nom, ID de joueur, résultat individuel, image ni jeton de session.</small></>}
 {baseline&&<button type="button" className="mss-bridge-action" disabled={busy} onClick={()=>onBaseline(null)}>Oublier le point de départ</button>}
 </div>;
}
