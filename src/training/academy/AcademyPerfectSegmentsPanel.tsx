import React from 'react';
import type { Profile } from '../../lib/types';
import { History } from '../../lib/history';
import { getCanonicalAccountScopeId } from '../../lib/canonicalAccountScope';
import { isDartsRecord } from '../../lib/dartsTelemetry';
import { extractPerfectVisits, perfectProfileKey, type PerfectVisit } from '../../lib/perfectSegments';
import { academyPerfectPlan } from './academyPerfectSegments';
import { BottomNavIcon } from '../../components/BottomNav';
export type AcademyPerfectLaunch = (targets:string[])=>void;
const label=(s:string)=>s==='B25'?'½ BULL':s==='B50'?'BULL':s;
export default function AcademyPerfectSegmentsPanel({profile,profiles,onLaunch,onStats,speak}:{profile?:Profile|null;profiles?:Profile[];onLaunch?:AcademyPerfectLaunch;onStats?:()=>void;speak:(text:string)=>void}) {
 const [revision,setRevision]=React.useState(0);
 const scope=getCanonicalAccountScopeId();
 const owner=JSON.stringify([scope,profile?.id||'']);
 const signature=JSON.stringify((profiles||[]).map((p:any)=>[p.id,p.name,p.aliases,p.isBot,p.bot,p.cpu,p.botLevel,p.kind,p.type]));
 const [snapshot,setState]=React.useState<{owner:string;visits:PerfectVisit[];loading:boolean;unread:number;error:boolean}>({owner,visits:[],loading:true,unread:0,error:false});
 const state=snapshot.owner===owner?snapshot:{owner,visits:[],loading:true,unread:0,error:false};
 React.useEffect(()=>{
   let timer:number|undefined;
   const refresh=()=>{window.clearTimeout(timer);timer=window.setTimeout(()=>setRevision(v=>v+1),400);};
   const events=['dc-history-updated','dc:account-history-local-change','mss-training-account-synced'];
   events.forEach(e=>window.addEventListener(e,refresh));
   return()=>{window.clearTimeout(timer);events.forEach(e=>window.removeEventListener(e,refresh));};
 },[]);
 React.useEffect(()=>{
   let active=true;
   const current=()=>active&&getCanonicalAccountScopeId()===scope;
   setState({owner,visits:[],loading:true,unread:0,error:false});
   if(!profile?.id)return()=>{active=false;};
   (async()=>{
     try{
       const rows=await History.list();const visits:PerfectVisit[]=[];const seen=new Set<string>();let unread=0;
       const all=[...(profiles||[]).filter(p=>p.id!==profile.id),profile];const key=perfectProfileKey(profile);
       for(const [i,row] of rows.entries()){
         if(!current())return;
         if(row.status!=='finished'||(row.sport&&!isDartsRecord(row)))continue;
         try{
           const full=await History.getCanonicalV4(row.id);if(!current())return;
           if(!full){unread++;continue;}
           if(!isDartsRecord(full))continue;
           const id=String(full.matchId??full.sessionId??full.id);if(seen.has(id))continue;seen.add(id);
           visits.push(...extractPerfectVisits(full,all).filter(v=>v.key===key));
         }catch{unread++;}
         if(i%5===0)await new Promise<void>(resolve=>window.setTimeout(resolve,0));
       }
       if(current())setState({owner,visits,loading:false,unread,error:false});
     }catch{if(current())setState({owner,visits:[],loading:false,unread:0,error:true});}
   })();
   return()=>{active=false;};
 },[owner,signature,profile?.name,revision]);
 const plan=React.useMemo(()=>academyPerfectPlan(state.visits),[state.visits]);
 const ready=!!profile?.id&&!state.loading&&!state.error&&!state.unread;
 const narration=!plan.stats.observed?'Je te propose de commencer par trois simples pour travailler le groupement.':`Tu as documenté ${plan.stats.closed} segments sur 62. ${plan.discovery.length?`Je te propose ${plan.discovery.map(label).join(', ')} pour compléter ta collection.`:'Ta collection est complète, nous allons renforcer ta maîtrise.'}`;
 const exercise=(title:string,targets:string[],description:string)=><div className="mssAcademyPerfectExercise"><strong>{title}</strong><span>{description}</span><div className="mssAcademyPerfectTargets">{targets.map(s=><b key={s} data-ring={s[0]} data-segment={s}>{label(s)}</b>)}</div><button type="button" className="mssAcademyLibraryButton" disabled={!ready||!onLaunch||!targets.length} onClick={()=>{if(getCanonicalAccountScopeId()===scope)onLaunch?.(targets);}}>LANCER · 20 VOLÉES ›</button></div>;
 if(!profile?.id)return <p>Associe un profil à ton compte MSS pour obtenir un diagnostic personnalisé.</p>;
 return <div className="mssAcademyPerfectPanel">
   <div className="mssAcademyPerfectHeading"><strong>{profile.name} · PRÉCISION</strong><button type="button" aria-label="Actualiser le diagnostic" onClick={()=>setRevision(v=>v+1)} disabled={state.loading}>↻</button></div>
   {state.loading?<p role="status">Analyse des volées enregistrées…</p>:state.error?<p role="alert">Historique indisponible. Actualise pour réessayer.</p>:<>
     {!!state.unread&&<p role="alert">{state.unread} partie(s) non lisible(s). Bilan partiel ; actualise avant de lancer un objectif personnalisé.</p>}
     <div className="mssAcademyPerfectMetrics"><div><b>{plan.stats.closed}/62</b><small>COLLECTION</small></div><div><b>{plan.stats.total}</b><small>VOLÉES PARFAITES</small></div><div><b>{plan.stats.observed?`${Math.round(plan.stats.total/plan.stats.observed*1000)/10}%`:'—'}</b><small>VOLÉES EXACTES PARFAITES</small></div></div>
     <div className="mssAcademyPerfectFamilies">{plan.families.map(f=><div key={f.family}><span>{({S:'Simples',D:'Doubles',T:'Triples',B:'Bulls'} as Record<string,string>)[f.family]}</span><progress max={f.size} value={f.closed}/><b>{f.closed}/{f.size}</b></div>)}</div>
     <div className="mssAcademyPerfectTrend"><strong>ÉVOLUTION · 30 JOURS</strong><span>{plan.recent.total} volées parfaites / {plan.recent.observed} exactes · période précédente : {plan.previous.total} / {plan.previous.observed}</span></div>
     <p className="mssAcademyFloatingDescription">{!plan.stats.observed?'Aucune volée exacte exploitable : Awena propose un exercice de découverte, pas un diagnostic de niveau.':'Les segments sont priorisés selon les réussites enregistrées. Un segment peu documenté ne signifie pas nécessairement un point faible.'}</p>
     <button type="button" className="mssAcademyLibraryButton" disabled={!ready} onClick={()=>speak(narration)}><BottomNavIcon name="live" size={18}/> ÉCOUTER AWENA</button>
     {!!plan.discovery.length&&exercise('COMPLÉTER MA COLLECTION',plan.discovery,'Une volée parfaite par cible pour débloquer de nouveaux segments.')}
     {plan.stats.observed>0&&exercise('RENFORCER LES SEGMENTS PEU DOCUMENTÉS',plan.weakest,'Une volée parfaite par cible, classées par nombre de réussites.')}
     {plan.mastery&&exercise(`OBJECTIF ${plan.mastery.next.toUpperCase()} · ${label(plan.mastery.segment)}`,[plan.mastery.segment],`${plan.mastery.count} réussites enregistrées ; encore ${plan.mastery.remaining} pour le prochain palier. Cette séance travaille une réussite supplémentaire.`)}
     {onStats&&<button type="button" className="mssAcademyLibraryButton" onClick={onStats}><BottomNavIcon name="stats" size={20}/> COLLECTION COMPLÈTE ›</button>}
   </>}
 </div>;
}
