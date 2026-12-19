import { HISTORY_INCIDENT_LOCAL_ONLY } from "../../lib/historyIncidentMode";
import * as React from 'react';
import { useAuthOnline } from '../../hooks/useAuthOnline';
import { getAccountScopeId } from '../../lib/accountScope';
import { readUniversalSync, summarizeSignals, UNIVERSAL_SYNC_EVENT, UNIVERSAL_SYNC_REQUEST } from '../../lib/universalSyncStatus';
import { getCompetitionSyncStatus, COMPETITION_SYNC_STATUS_EVENT } from '../../lib/tournaments/competitionAccountSync';
import { listGameSlotConflicts, chooseGameSlotConflict } from '../../lib/gameSlotAccountSync';
import { getDartsDraftConflict, chooseDartsDraftConflict } from '../../lib/dartsDraftAccountSync';
import { DARTS_DRAFT_MODES, DARTS_DRAFT_SYNC_EVENT, type DartsDraftMode } from '../../lib/dartsMatchDrafts';
import { listHistoryLiveConflicts, chooseHistoryLiveConflict, LIVE_CONFLICT_EVENT } from '../../lib/historyLiveAccountSync';
import { GAME_SLOT_CONFLICT_EVENT } from '../../lib/gameSlotStorage';
import { readAuthoritativeRestorePending } from '../../lib/restoreAuthority';
import { inspectUniversalInventory, type UniversalInventory } from '../../lib/universalSyncInventory';
import { scanHistoryRecovery, recoverQuarantinedHistory, type HistoryRecoveryScan, type HistoryRecoveryCandidate } from '../../lib/accountOwnedSync';

const categories = [
 ['competition','🏆','Compétitions','Tournois et résultats privés'],
 ['local_profiles','👤','Profils locaux','Identités et données de joueurs'],
 ['bots','🤖','Bots CPU','Bots personnalisés'],
 ['dart_sets','🎯','Dartsets','Bibliothèque et favoris'],
 ['teams','👥','Équipes privées','Rattachements et équipes personnelles'],
 ['organizations','🏛️','Organisations / clubs','Projections collectives — couverture partielle'],
 ['avatar_gallery','🖼️','Galerie','Métadonnées des avatars'],
 ['media','📷','Images privées','Coffre média P4 — hors médias publics'],
 ['history_match','📊','Historique / stats','Parties terminées, statistiques dérivées'],
 ['stats_sources','🎓','Training / académie','Séances et progression — couverture partielle'],
 ['drafts','🎮','Brouillons DARTS','5 vies, Chase, Halve-it, Split Score'],
 ['live','⏯️','Reprises History V4','Checkpoints compatibles — couverture partielle'],
 ['games','⚽','Jeux multisports / configs','Stores compatibles P9'],
 ['personal','💪','FIT / Running / Awena','Stores compatibles P10'],
 ['organization_workspace','🗂️','Espace organisation','Document privé de travail'],
 ['runtime','☁️','Connexion au moteur','Derniers signaux du compte'],
] as const;
const clock=(at?:number)=>at?new Date(at).toLocaleString():'—';
const labels:Record<string,string>={synced:'Synchronisé (dernier signal)',pending:'En attente',conflict:'Conflit',limited:'Limite / rattachement',error:'Erreur',offline:'Hors ligne',syncing:'En cours',idle:'Non vérifié',starting:'En cours',ready:'Moteur prêt',observed:'Actualisation observée',realtime:'Signal Realtime',requested:'Demandé',unknown:'Non vérifié','cloud-paused':'Service suspendu','migration-required':'Migration nécessaire'};
const color=(state:string)=>['synced','observed','ready'].includes(state)?'#71dca4':state==='error'||state==='conflict'?'#ff9595':state==='unknown'||state==='idle'?'#a1aab8':'#ffd279';
export default function UniversalSyncCenter({theme}:{theme:any}){
 const {session}=useAuthOnline();
 const uid=session?.user?.id||null;
 const owner=uid&&uid===getAccountScopeId()?uid:null;
 const [tab,setTab]=React.useState<'status'|'conflicts'|'limits'>('status');
 const [,redraw]=React.useState(0);
 const [audit,setAudit]=React.useState<{owner:string;data?:UniversalInventory;error?:string;busy:boolean}|null>(null);
 const [recovery,setRecovery]=React.useState<{owner:string;data?:HistoryRecoveryScan;busy:boolean;message?:string;error?:boolean;page:number}|null>(null);
 const recoveryLock=React.useRef(false);
 const [request,setRequest]=React.useState<{owner:string;at:number}|null>(null);
 React.useEffect(()=>{
  let timer:number|undefined;
  const refresh=()=>{if(timer!==undefined)return;timer=window.setTimeout(()=>{timer=undefined;redraw(n=>n+1);},150);};
  const events=[UNIVERSAL_SYNC_EVENT,COMPETITION_SYNC_STATUS_EVENT,DARTS_DRAFT_SYNC_EVENT,LIVE_CONFLICT_EVENT,GAME_SLOT_CONFLICT_EVENT,'online','offline','storage','focus'];
  events.forEach(e=>window.addEventListener(e,refresh));
  const tick=window.setInterval(refresh,5000); // UI clock only; no network polling.
  return()=>{events.forEach(e=>window.removeEventListener(e,refresh));window.clearInterval(tick);if(timer!==undefined)window.clearTimeout(timer);};
 },[]);
 const snapshot=readUniversalSync(owner);
 const connected=!!owner&&snapshot.active;
 const online=navigator.onLine!==false;
 const competition=owner?getCompetitionSyncStatus():null;
 const competitionOwn=competition?.userId===owner?competition:null;
 const slotConflicts=owner&&connected?listGameSlotConflicts(owner):[];
 const draftConflicts=owner&&connected?DARTS_DRAFT_MODES.flatMap(mode=>{const c=getDartsDraftConflict(owner,mode);return c?[{mode,...c}]:[]}):[];
 const liveConflicts=owner&&connected?listHistoryLiveConflicts(owner):[];
 const conflictCount=slotConflicts.length+draftConflicts.length+liveConflicts.length;
 const importing=sessionStorage.getItem('dc_cloud_restore_in_progress_v2')==='1';
 const restoring=!!owner&&(!!readAuthoritativeRestorePending(owner)||importing);
 const cooling=!!request&&request.owner===owner&&Date.now()-request.at<30000;
 const requestSignal=snapshot.groups.request?.[0];
 const currentAudit=audit?.owner===owner?audit:null;
 async function runAudit(){if(!owner||!connected||!online||importing||currentAudit?.busy)return;const captured=owner;setAudit({owner:captured,busy:true});try{const data=await inspectUniversalInventory(captured);setAudit(old=>old?.owner===captured?{owner:captured,data,busy:false}:old);}catch{setAudit(old=>old?.owner===captured?{owner:captured,error:'Audit indisponible ou incomplet. Vérifie la session, le réseau et les migrations.',busy:false}:old);}}
 const currentRecovery=recovery?.owner===owner?recovery:null;
 const recoveryDisabled=!owner||!connected||!online||restoring||!!currentRecovery?.busy;
 async function scanRecovery(){
  if(recoveryDisabled||!owner||recoveryLock.current)return;
  const captured=owner;recoveryLock.current=true;setRecovery({owner:captured,busy:true,page:0});
  try{const data=await scanHistoryRecovery(captured);setRecovery(old=>old?.owner===captured?{owner:captured,data,busy:false,page:0}:old);}
  catch(e){setRecovery(old=>old?.owner===captured?{owner:captured,busy:false,page:0,error:true,message:e instanceof Error?e.message:'Diagnostic indisponible.'}:old);}
  finally{recoveryLock.current=false;}
 }
 async function recoverOne(candidate:HistoryRecoveryCandidate){
  if(recoveryDisabled||!owner||recoveryLock.current||!currentRecovery?.data?.candidates.some(c=>c===candidate))return;
  if(!window.confirm('Republier cette partie terminée depuis cet appareil ? Une ancienne suppression distante sera levée pour cette partie uniquement. Vérifie que tu souhaites bien la conserver.'))return;
  const captured=owner;recoveryLock.current=true;setRecovery(old=>old?.owner===captured?{...old,busy:true,message:undefined,error:false}:old);
  let confirmed=false;
  try{await recoverQuarantinedHistory(captured,candidate);confirmed=true;setAudit(null);const data=await scanHistoryRecovery(captured);setRecovery(old=>old?.owner===captured?{owner:captured,data,busy:false,page:Math.min(old.page,Math.max(0,Math.ceil(data.candidates.length/10)-1)),message:'Republication confirmée sur le compte. Les autres appareils doivent encore la récupérer.'}:old);}
  catch(e){setAudit(null);setRecovery(old=>old?.owner===captured?{owner:captured,busy:false,page:0,error:!confirmed,message:confirmed?'Republication confirmée ; nouveau diagnostic indisponible. Relance le diagnostic.':e instanceof Error?e.message:'Récupération non confirmée. Relance le diagnostic.'}:old);}
  finally{recoveryLock.current=false;}
 }
 const card:React.CSSProperties={border:`1px solid ${theme.borderSoft}`,borderRadius:13,padding:12,background:'rgba(255,255,255,.025)',minWidth:0};
 const button:React.CSSProperties={border:`1px solid ${theme.borderSoft}`,borderRadius:10,padding:'9px 10px',background:'rgba(0,0,0,.2)',color:theme.text,fontWeight:850,cursor:'pointer'};
 function reconcile(){if(!owner||!connected||!online||restoring||cooling||owner!==getAccountScopeId())return;setRequest({owner,at:Date.now()});window.dispatchEvent(new CustomEvent(UNIVERSAL_SYNC_REQUEST,{detail:{userId:owner}}));}
 function resolve(fn:()=>void){if(!owner||owner!==getAccountScopeId()||!connected||restoring)return;if(window.confirm('Conserver cette version ? La résolution sera revérifiée par le moteur avant application.'))fn();}
 const report=()=>JSON.stringify({generatedAt:new Date().toISOString(),online,active:connected,overflow:snapshot.overflow,categories:categories.map(([id])=>({id,...summarizeSignals(snapshot.groups[id]),...(id==='competition'?{state:competitionOwn?.state||'unknown',at:competitionOwn?.at,unclaimed:competitionOwn?.unclaimed}:{})})),conflicts:conflictCount,inventory:currentAudit?.data},null,2);
 const copy=async()=>{try{await navigator.clipboard.writeText(report());}catch{window.alert('Copie indisponible sur cet appareil.');}};
 const choiceButtons=(local:boolean,remote:boolean,fn:(v:'local'|'remote')=>void)=><div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{(['local','remote'] as const).map(v=><button type="button" style={button} key={v} disabled={restoring||!online||(v==='local'?!local:!remote)} onClick={()=>resolve(()=>fn(v))}>{v==='local'?'Garder cet appareil':'Garder le compte'}</button>)}</div>;
 if(HISTORY_INCIDENT_LOCAL_ONLY)return <section aria-label="Centre universel de synchronisation" style={{...card,color:theme.text,display:'grid',gap:8}}><strong style={{color:'#ffd279'}}>MSS UNIVERSAL SYNC — MODE PROTECTION</strong><div>Réplication et republication suspendues. Les parties restent sur cet appareil.</div><div style={{fontSize:12,color:theme.textSoft}}>La restauration manuelle reste disponible dans Sauvegarde. Elle ajoute les parties manquantes sans effacer les parties locales complètes. Ne réactive pas la synchronisation avant validation sur les appareils.</div></section>;
 return <section style={{display:'grid',gap:10,color:theme.text,minWidth:0}} aria-label="Centre universel de synchronisation">
  <div style={card}>
   <div style={{fontWeight:950,color:theme.primary,fontSize:17}}>☁ MSS UNIVERSAL SYNC</div>
   <div style={{fontSize:12,margin:'6px 0',color:theme.textSoft}}>{!connected?'Compte ou moteur indisponible':!online?'Hors connexion — les données restent sur cet appareil':restoring?'Restauration en cours — réconciliation suspendue':'Moteur du compte actif · état observé sur cet appareil'}</div>
   <button type="button" style={{...button,width:'100%',color:theme.primary,opacity:!connected||!online||restoring||cooling?0.55:1}} disabled={!connected||!online||restoring||cooling} onClick={reconcile}>↻ {cooling?'Demande récente':'SYNCHRONISER MAINTENANT'}</button>
   {request&&request.owner===owner&&<div role="status" style={{fontSize:11,marginTop:6,color:theme.textSoft}}>{requestSignal?.state==='requested'?'Réconciliation demandée. Consulte les états ci-dessous ; la fin du transfert n’est pas garantie.':'Demande différée ou moteur indisponible. Réessaie après le délai de protection.'}</div>}
   <p style={{fontSize:11,margin:'8px 0 0',color:theme.textSoft}}>Aucune restauration ni publication forcée. Les protections réseau, quotas et conflits restent actives.</p>
  </div>
  <nav aria-label="Vues synchronisation" style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:5}}>{(['status','conflicts','limits'] as const).map(v=><button type="button" key={v} aria-pressed={tab===v} onClick={()=>setTab(v)} style={{...button,padding:'9px 4px',fontSize:11,color:tab===v?theme.primary:theme.textSoft,borderColor:tab===v?theme.primary:theme.borderSoft}}>{v==='status'?'◉ ÉTATS':v==='conflicts'?`⚠ CONFLITS (${conflictCount})`:'▤ QUOTAS'}</button>)}</nav>
  {tab==='status'&&<>
   <div style={{fontSize:11,color:theme.textSoft}}>Signaux de cette session uniquement. Un état positif ne prouve pas une parité intégrale. Les éléments non observés ne sont jamais marqués synchronisés.{snapshot.overflow?' Journal limité : des signaux anciens ont été écartés.':''}</div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,210px),1fr))',gap:7}}>{categories.map(([id,icon,label,detail])=>{
    const values=snapshot.groups[id]||[];const summary=summarizeSignals(values);const last=values.reduce<(typeof values)[number]|undefined>((a,b)=>!a||b.at>a.at?b:a,undefined);
    const state=id==='competition'?competitionOwn?.state||'unknown':summary.conflicts?'conflict':summary.pending?(last?.state==='synced'||last?.state==='observed'?'pending':last?.state||'pending'):last?.state||'unknown';
    const text=labels[state]||'Signal observé';
    return <article key={id} style={{...card,padding:9}}><div style={{fontSize:12,fontWeight:900}}>{icon} {label}</div><div style={{color:color(state),fontSize:11,fontWeight:800,marginTop:3}}>{text}</div><div style={{fontSize:10.5,color:theme.textSoft,marginTop:4,overflowWrap:'anywhere'}}>{detail}<br/>{id==='competition'?(competitionOwn?.message||'Aucune vérification observée'):summary.pending?`${summary.pending} signal(aux) à surveiller${summary.quota?' · quota signalé':''}`:'Aucun signal en attente observé'}<br/>Dernier succès observé : {clock(summary.lastOk||(id==='competition'&&competitionOwn?.state==='synced'?competitionOwn.at:undefined))}<br/>Dernier signal : {clock(id==='competition'?competitionOwn?.at:last?.at)}</div></article>;
   })}</div>
   <div style={card}><strong>Couverture non confirmée</strong><p style={{fontSize:11,color:theme.textSoft,marginBottom:0}}>Thème/langue (moteur séparé), MSS KIDS, médias publics, certains modes sans checkpoint complet, challenges et données Health/GPS : aucune parité globale attestée par ce centre.</p></div>
  </>}
  {tab==='conflicts'&&<div style={{display:'grid',gap:7}}>
   {!conflictCount&&<div style={card}>Aucun conflit de reprise ou de configuration détecté pendant cette session. Cela ne garantit pas l’absence de conflit sur les autres moteurs.</div>}
   {slotConflicts.map(c=><article key={'slot:'+c.key} style={card}><strong>{c.key.startsWith('spider:')?'SPIDER':c.key.replace(/^dc_(modecfg|wave61_cfg)_/,'').slice(0,100)}</strong><p style={{fontSize:11}}>Appareil : {clock(c.localTime)} · Compte : {clock(c.remoteTime)}</p>{choiceButtons(true,!!c.remoteTime,v=>chooseGameSlotConflict(owner!,c.key,v))}</article>)}
   {draftConflicts.map(c=><article key={'draft:'+c.mode} style={card}><strong>{c.mode.toUpperCase()}</strong><p style={{fontSize:11}}>Appareil : {clock(c.local?.time)}{c.local?.deleted?' (suppression)':''} · Compte : {clock(c.remote?.time)}{c.remote?.deleted?' (suppression)':''}</p>{choiceButtons(!!c.local,!!c.remote,v=>chooseDartsDraftConflict(owner!,c.mode as DartsDraftMode,v))}</article>)}
   {liveConflicts.map(c=><article key={'live:'+c.id} style={card}><strong>Partie {c.id.slice(0,40)}</strong><p style={{fontSize:11}}>Appareil : {clock(c.local?.time)} · Compte : {clock(c.remote?.time)}</p>{choiceButtons(!!c.local&&!!c.remote,!!c.local&&!!c.remote,v=>chooseHistoryLiveConflict(owner!,c.id,v))}</article>)}
   <div style={{fontSize:11,color:theme.textSoft}}>Les conflits Training et compétitions restent à traiter dans leurs moteurs respectifs. Les choix ne sont pas déclarés appliqués avant confirmation du moteur.</div>
  </div>}
  {tab==='limits'&&<div style={{display:'grid',gap:7}}><div style={card}><strong>Plafonds configurés</strong><p style={{fontSize:11,color:theme.textSoft}}>Ce sont les limites programmées, pas la consommation réelle ni les quotas de facturation Supabase.</p>{[['Compétitions','4 Mio / compte'],['Médias privés','8 Mio / compte · 400 références'],['Historique','8 Mio / compte'],['Jeux + FIT + Awena P9/P10','4 Mio partagés / compte'],['Reprises P8 et P8 BIS','2,5 Mio / compte par moteur'],['Training','4 Mio / document']].map(([a,b])=><div key={a} style={{display:'flex',justifyContent:'space-between',gap:8,fontSize:11,padding:'7px 0',borderTop:`1px solid ${theme.borderSoft}`}}><span>{a}</span><strong style={{textAlign:'right'}}>{b}</strong></div>)}<p style={{fontSize:11,color:theme.textSoft}}>Références média observées : {currentAudit?.data?.mediaRefs??snapshot.groups.media?.[0]?.count??'—'} / 400. La consommation réelle en octets, le trafic et les limites globales du projet restent consultables dans Supabase.</p></div><div style={card}><strong>Alertes connues</strong><p style={{fontSize:11}}>{Object.entries(snapshot.groups).filter(([,v])=>summarizeSignals(v).quota).map(([k])=>categories.find(c=>c[0]===k)?.[2]||k).join(' · ')||'Aucun signal de quota observé dans cette session.'}{competitionOwn?.state==='limited'?' · Compétitions : limite ou rattachement à contrôler.':''}</p></div></div>}
  <div style={card}>
   <strong>Récupération des quarantaines · P13B</strong><p style={{fontSize:11,color:theme.textSoft}}>Republication volontaire, partie par partie, depuis une copie locale terminée. Aucun effacement ni changement des révisions locales. Les copies absentes ou bloquées sur cet appareil ne sont pas récupérables ici.</p>
   <button type="button" style={button} disabled={recoveryDisabled} onClick={()=>void scanRecovery()}>{currentRecovery?.busy?'Opération en cours…':'RECHERCHER LES PARTIES RÉCUPÉRABLES'}</button>
   {currentRecovery?.message&&<p role="status" style={{fontSize:11,color:currentRecovery.error?'#ff9595':'#71dca4'}}>{currentRecovery.message}</p>}
   {currentRecovery?.data&&<div style={{fontSize:11,marginTop:8,display:'grid',gap:6}}>
    <div>{currentRecovery.data.total} quarantaines · {currentRecovery.data.candidates.length} candidates locales · {currentRecovery.data.unavailable} sans copie locale utilisable ou bloquées. Le contenu complet est vérifié avant republication.</div>
    {currentRecovery.data.candidates.slice(currentRecovery.page*10,currentRecovery.page*10+10).map(c=><div key={c.id} style={{...card,padding:8,display:'grid',gap:4}}><strong>{c.kind.toUpperCase()} · {clock(c.localRevision>1?c.localRevision:undefined)}</strong><span style={{overflowWrap:'anywhere',color:theme.textSoft}}>ID : {c.id} · Quarantaine : {new Date(c.deletedAt).toLocaleString()}</span><button type="button" style={button} disabled={recoveryDisabled} onClick={()=>void recoverOne(c)}>REPUBLIER CETTE PARTIE</button></div>)}
    {currentRecovery.data.candidates.length>10&&<div style={{display:'flex',gap:8,alignItems:'center'}}><button type="button" style={button} disabled={recoveryDisabled||currentRecovery.page===0} onClick={()=>setRecovery(old=>old?{...old,page:old.page-1}:old)}>Précédent</button><span>{currentRecovery.page+1}/{Math.ceil(currentRecovery.data.candidates.length/10)}</span><button type="button" style={button} disabled={recoveryDisabled||(currentRecovery.page+1)*10>=currentRecovery.data.candidates.length} onClick={()=>setRecovery(old=>old?{...old,page:old.page+1}:old)}>Suivant</button></div>}
   </div>}
  </div>
  <button type="button" style={button} disabled={!connected} onClick={()=>void copy()}>Copier le diagnostic simplifié (sans données de jeu)</button>
  <div style={card}>
   <strong>Vérification de parité · lecture seule</strong><p style={{fontSize:11,color:theme.textSoft}}>Compare les identifiants et révisions des parties terminées, distingue les suppressions en quarantaine et mesure le volume JSON des compétitions du compte. Aucun transfert de contenu ni aucune écriture. Maximum 1 000 documents History, suppressions comprises, par audit.</p>
   <button type="button" style={button} disabled={!connected||!online||importing||!!currentAudit?.busy} onClick={()=>void runAudit()}>{currentAudit?.busy?'Analyse…':'VÉRIFIER LES DONNÉES'}</button>
   {currentAudit?.error&&<p role="alert" style={{fontSize:11,color:'#ff9595'}}>{currentAudit.error}</p>}
   {currentAudit?.data&&<div style={{fontSize:11,lineHeight:1.6,marginTop:8}}><div>Audit : {clock(currentAudit.data.at)}</div><div>Historique local : {currentAudit.data.history.local} · Compte : {currentAudit.data.history.remote??'—'}</div><div>Absents de cet appareil : {currentAudit.data.history.missingLocal??'Non vérifié'} · Absents du compte : {currentAudit.data.history.missingRemote??'Non vérifié'}</div><div style={{fontWeight:850,color:currentAudit.data.history.state==='aligned'?'#71dca4':'#ffd279'}}>{currentAudit.data.history.state==='aligned'?'Identifiants et révisions alignés':currentAudit.data.history.state==='incomplete'?'Parité non vérifiable':'Écarts à traiter — aucune suppression automatique'}</div><div>Absentes ici, sans blocage connu : {currentAudit.data.history.pullable??'—'} · Absentes du compte, hors blocage : {currentAudit.data.history.pushable??'—'}</div><div>Révisions plus récentes : appareil {currentAudit.data.history.localNewer??'—'} · compte {currentAudit.data.history.remoteNewer??'—'}</div><div>Anciennes suppressions côté compte : {currentAudit.data.history.remoteQuarantined??'—'} · dont parties présentes ici : {currentAudit.data.history.quarantinedWithLocal??'—'}</div><div>Parties distantes bloquées par une suppression locale : {currentAudit.data.history.localBlocked??'—'}</div><div style={{color:theme.textSoft}}>Les quarantaines sont comptées séparément des envois ordinaires et ne sont jamais effacées ou réactivées par cet audit.</div><div>Compétitions : {currentAudit.data.competition?`${(currentAudit.data.competition.bytes/1048576).toFixed(2)} / 4 Mio · ${currentAudit.data.competition.count} documents`:'Non vérifié'}</div><div>Médias : {currentAudit.data.mediaRefs??'—'} / 400 références</div>{currentAudit.data.warnings.map(w=><div key={w} style={{color:'#ffd279'}}>{w}</div>)}<div style={{color:theme.textSoft}}>Identifiants et horodatages uniquement : ne vérifie pas l’égalité du contenu ni les modifications simultanées. Audit ponctuel, non transactionnel.</div></div>}
  </div>
 </section>;
}
