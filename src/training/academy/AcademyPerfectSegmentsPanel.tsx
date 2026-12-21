import { usePerfectHistoryScan } from '../../lib/usePerfectHistoryScan';
import * as React from 'react';
import type { Profile } from '../../lib/types';
import { getCanonicalAccountScopeId } from '../../lib/canonicalAccountScope';
import { perfectProfileKey } from '../../lib/perfectSegments';
import { academyPerfectPlan } from './academyPerfectSegments';
import { BottomNavIcon } from '../../components/BottomNav';
export type AcademyPerfectLaunch = (targets:string[])=>void;
const label=(s:string)=>s==='B25'?'½ BULL':s==='B50'?'BULL':s;
export default function AcademyPerfectSegmentsPanel({profile,profiles,onLaunch,onStats,speak}:{profile?:Profile|null;profiles?:Profile[];onLaunch?:AcademyPerfectLaunch;onStats?:()=>void;speak:(text:string)=>void}) {
 const scope=getCanonicalAccountScopeId();
 const all=profile?[...(profiles||[]).filter(p=>p.id!==profile.id),profile]:(profiles||[]);
 const signature=JSON.stringify(all.map((p:any)=>[p.id,p.name,p.aliases,p.isBot,p.bot,p.cpu,p.botLevel,p.kind,p.type]));
 const scan=usePerfectHistoryScan(all,signature,!!profile?.id);
 const key=profile?perfectProfileKey(profile):'';
 const state={...scan,visits:scan.visits.filter(v=>v.key===key),unread:scan.progress.unread};
 const plan=React.useMemo(()=>academyPerfectPlan(state.visits),[state.visits]);
 const ready=!!profile?.id&&!state.loading&&!state.error&&!state.unread;
 const narration=!plan.stats.observed?'Je te propose de commencer par trois simples pour travailler le groupement.':`Tu as documenté ${plan.stats.closed} segments sur 62. ${plan.discovery.length?`Je te propose ${plan.discovery.map(label).join(', ')} pour compléter ta collection.`:'Ta collection est complète, nous allons renforcer ta maîtrise.'}`;
 const exercise=(title:string,targets:string[],description:string)=><div className="mssAcademyPerfectExercise"><strong>{title}</strong><span>{description}</span><div className="mssAcademyPerfectTargets">{targets.map(s=><b key={s} data-ring={s[0]} data-segment={s}>{label(s)}</b>)}</div><button type="button" className="mssAcademyLibraryButton" disabled={!ready||!onLaunch||!targets.length} onClick={()=>{if(getCanonicalAccountScopeId()===scope)onLaunch?.(targets);}}>LANCER · 20 VOLÉES ›</button></div>;
 if(!profile?.id)return <p>Associe un profil à ton compte MSS pour obtenir un diagnostic personnalisé.</p>;
 return <div className="mssAcademyPerfectPanel">
   <div className="mssAcademyPerfectHeading"><strong>{profile.name} · PRÉCISION</strong><button type="button" aria-label="Actualiser le diagnostic" onClick={scan.refresh} disabled={state.loading}>↻</button></div>
   {state.loading&&!state.hasData?<p role="status">Analyse des volées enregistrées… {scan.progress.done}/{scan.progress.total}</p>:state.error?<p role="alert">Historique indisponible. Actualise pour réessayer.</p>:<>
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
