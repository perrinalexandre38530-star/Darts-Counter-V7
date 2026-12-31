import React from 'react';
import { createPortal } from 'react-dom';
import { aggregateProSamples, groupProSamples, proDefault, type ProFilter, type ProSample } from '../lib/x01ProLongitudinal';
import type { loadProLongitudinal } from '../lib/x01ProLongitudinalLoader';
import ShoveFloatingHeader from './ShoveFloatingHeader';
import tickerX01 from '../assets/tickers/ticker_x01.png';
import './X01ProVisual.css';
import { BottomNavIcon } from './BottomNav';
import { buildPerformancePlan, periodComparison, trainingMatchComparison, observedScoringSectors, performanceProgramPrefix } from '../lib/x01PerformanceCoach';
import { loadTrainingProgramSessions } from '../training/profile/trainingPlanTracker';
import { TRAINING_EXERCISE_CATALOG } from '../training/catalog/trainingExerciseCatalog';
import { useAwenaOptional } from '../awena/AwenaProvider';
import X01PerformanceGoalPanel from './X01PerformanceGoalPanel';
import { performanceGoalKey } from '../lib/x01PerformanceGoals';

type Result=Awaited<ReturnType<typeof loadProLongitudinal>>;
type Props={profileId:string;profileName:string;accent:string;lang:string;accountProfileId?:string|null;go?:(tab:string,params?:any)=>void};
type Tab='progress'|'records'|'compare'|'coach';
const fmt=(n:number|null,lang:string,dec=2)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString(lang.startsWith('fr')?'fr-FR':'en-GB',{maximumFractionDigits:dec,minimumFractionDigits:dec});
export default function X01ProLongitudinalPanel(props:Props){
  const [open,setOpen]=React.useState(false);
  const button=React.useRef<HTMLButtonElement>(null);
  const fr=props.lang.startsWith('fr');
  return <><button ref={button} type="button" className="xpl-launch" style={{'--xpl-accent':props.accent} as React.CSSProperties} onClick={()=>setOpen(true)}><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 3v18h18M5 15l5-5 4 4 6-8"/></svg>{fr?'ANALYSE PRO · PROGRESSION':'PRO ANALYSIS · PROGRESS'}</button>{open&&<ProDialog {...props} onClose={()=>{setOpen(false);button.current?.focus();}}/>}</>;
}
function ProDialog({profileId,profileName,accent,lang,onClose,accountProfileId,go}:Props&{onClose:()=>void}){
  const fr=lang.startsWith('fr'), tr=(a:string,b:string)=>fr?a:b;
  const awena=useAwenaOptional();
  const [coachReply,setCoachReply]=React.useState('');
  const [asking,setAsking]=React.useState(false);
  const requestVersion=React.useRef(0);
  const [filter,setFilter]=React.useState<ProFilter>(proDefault);
  const [limit,setLimit]=React.useState(25);
  const [tab,setTab]=React.useState<Tab>('progress');
  const bodyRef=React.useRef<HTMLDivElement>(null);
  const [filtersOpen,setFiltersOpen]=React.useState(false);
  const [result,setResult]=React.useState<Result|null>(null);
  const [status,setStatus]=React.useState<'loading'|'ready'|'error'>('loading');
  const [progress,setProgress]=React.useState([0,0]);
  const [revision,setRevision]=React.useState(0);
  const [dartSetNames,setDartSetNames]=React.useState<Record<string,string>>({});
  const ref=React.useRef<HTMLDivElement>(null);
  const closeRef=React.useRef(onClose);closeRef.current=onClose;
  React.useEffect(()=>{
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    const handle=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeRef.current();}
      if(e.key==='Tab'){
        const items=[...ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]),select:not([disabled]),input:not([disabled]),summary,[tabindex="0"]')||[]].filter(el=>el.getClientRects().length>0);
        if(!items.length)return;
        if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items[items.length-1].focus();}
        if(!e.shiftKey&&document.activeElement===items[items.length-1]){e.preventDefault();items[0].focus();}
      }
    };document.addEventListener('keydown',handle,true);return()=>document.removeEventListener('keydown',handle,true);
  },[]);
  React.useEffect(()=>{
    const abort=new AbortController();setStatus('loading');setResult(null);setProgress([0,0]);setDartSetNames({});
    (async()=>{
      try{
        const {loadProLongitudinal}=await import('../lib/x01ProLongitudinalLoader');
        if(abort.signal.aborted)return;
        const data=await loadProLongitudinal(profileId,filter,abort.signal,(n,total)=>setProgress([n,total]));
        if(abort.signal.aborted)return;
        setResult(data);setStatus('ready');
        try{
          const {getDartSetById}=await import('../lib/dartSetsStore');
          if(abort.signal.aborted)return;
          const labels:Record<string,string>={};
          for(const id of new Set(data.rows.map(r=>r.dartSetId).filter((id):id is string=>!!id))){const d=getDartSetById(id);if(d?.name)labels[id]=d.name;}
          setDartSetNames(labels);
        }catch{/* Historical ID remains visible if current catalogue is unavailable. */}
      }catch(err){if(!abort.signal.aborted){console.warn('[X01] longitudinal analysis',err);setStatus('error');}}
    })();return()=>abort.abort();
  },[profileId,filter,revision]);
  const update=<K extends keyof ProFilter,>(k:K,v:ProFilter[K])=>setFilter(old=>({...old,[k]:v}));
  const rows=(result?.rows||[]).slice(0,limit);
  const a=aggregateProSamples(rows);
  const previous=aggregateProSamples(rows.slice(10,20)),recent=aggregateProSamples(rows.slice(0,10));
  const delta=rows.length>=20&&previous.avg3!=null&&recent.avg3!=null?recent.avg3-previous.avg3:null;
  const f=(n:number|null,d=2)=>fmt(n,lang,d), pc=(n:number|null)=>n==null?'—':`${f(n,1)} %`;
  const kpi=(label:string,value:string,sub?:string)=><div className="xpl-kpi"><small>{label}</small><b>{value}</b>{sub&&<span>{sub}</span>}</div>;
  const table=(columns:string[],data:(string|number)[][])=><div className="xpl-table-scroll" tabIndex={0} role="region" aria-label={columns.join(' · ')}><table><thead><tr>{columns.map((v,i)=><th key={i} scope="col">{v}</th>)}</tr></thead><tbody>{data.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>;
  const plan=buildPerformancePlan(profileId,rows,filter);
  const canTrain=!!go&&accountProfileId===profileId;
  const sectors=observedScoringSectors(rows).slice(0,5);
  React.useEffect(()=>{requestVersion.current++;setCoachReply('');setAsking(false);return()=>{requestVersion.current++;};},[profileId,filter,limit,result]);
  const loadedRows=result?.rows||[];
  const now=Date.now();
  const windows=[7,30].map(days=>({days,...periodComparison(loadedRows,days,now)}));
  const lastTraining=canTrain?loadTrainingProgramSessions(profileId).find(r=>r.programId.startsWith(performanceProgramPrefix(filter))):undefined;
  const beforeAfter=lastTraining?trainingMatchComparison(loadedRows,lastTraining.endedAt,7,now):null;
  const advice:string[]=[];
  if(a.count>=5){
    if(a.qualifiedMatches>=3&&a.doubleAttempts>=20&&a.doubleRate!=null&&a.doubleRate<30)advice.push(tr('DOUBLES : travaille les doubles de finition (Bob’s 27 / Finish DO). Priorité aux doubles disposant d’au moins 10 tentatives confirmées.','DOUBLES: practise finishing doubles (Bob’s 27 / Finish DO). Prioritise targets with at least 10 confirmed attempts.'));
    if(a.opportunities>=20&&a.checkout!=null&&a.checkout<25)advice.push(tr('FINISH DO : répète les combinaisons de sortie et les mises en position. Le taux mesuré ici est par volée, pas par double.','FINISH DO: rehearse checkout combinations and set-up shots. This rate is per visit, not per dart at double.'));
    if(a.pressureN>=10&&a.freeN>=10&&a.pressureRate!=null&&a.freeRate!=null&&a.freeRate-a.pressureRate>=10)advice.push(tr('PRESSION : simule des fins de manche où ton adversaire est sur une sortie. Ton taux sous pression est inférieur d’au moins 10 points à celui sans pression.','PRESSURE: simulate legs where your opponent is on a checkout. Your pressure conversion is at least 10 percentage points below your unpressured rate.'));
    if(delta!=null&&delta<=-5)advice.push(tr('RÉGULARITÉ : alterne des séries de First 9 et de scoring X01. La moyenne des dix derniers matchs a baissé d’au moins 5 points.','CONSISTENCY: alternate First 9 and X01 scoring drills. Your latest ten-match average has dropped at least five points.'));
    const weak=a.targets.filter(t=>t.attempts>=10&&t.rate!=null).sort((x,y)=>x.rate!-y.rate!)[0];
    if(weak&&weak.rate!<40)advice.push(`${tr('DOUBLE À TRAVAILLER','DOUBLE TO PRACTISE')} : ${weak.target===25?'BULL50':`D${weak.target}`} · ${pc(weak.rate)} (${weak.successes}/${weak.attempts}).`);
  }
  return createPortal(<div className="xpl-overlay" onClick={e=>{if(e.currentTarget===e.target)onClose();}}><section ref={ref} className="xpl-dialog" role="dialog" aria-modal="true" aria-label={tr('Analyse PRO X01','X01 PRO analysis')} style={{'--xpl-accent':accent} as React.CSSProperties}>
    <div className="xpl-header"><ShoveFloatingHeader title={tr('ANALYSE PRO X01','X01 PRO ANALYSIS')} accent={accent} onClose={onClose} tickerSrc={tickerX01} tickerAlt="X01"/><strong>{profileName}</strong></div>
    <div className="xpl-body" ref={bodyRef}>
      <details className="xpl-filters-panel" open={filtersOpen} onToggle={e=>setFiltersOpen(e.currentTarget.open)}><summary>{tr('FILTRES','FILTERS')} <span className="xpl-filter-summary">{filter.startScore} · {filter.outMode.toUpperCase()} OUT · {filter.scope.toUpperCase()} · {({solo:tr('Solo','Solo'),duo:tr('Duel','Duel'),multi:tr('Multi','Multi'),team:tr('Équipes','Teams')})[filter.variant]}{filter.includeEstimated?' *':''}</span></summary>
      <div className="xpl-filters">
        <label>{tr('Départ','Start')}<select value={filter.startScore} onChange={e=>update('startScore',Number(e.target.value))}>{[301,501,701,901,1001].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
        <label>{tr('Format','Format')}<select value={filter.variant} onChange={e=>update('variant',e.target.value as ProFilter['variant'])}>{(['solo','duo','multi','team'] as const).map((v,i)=><option key={v} value={v}>{[tr('Solo','Solo'),tr('Duel','Duel'),tr('Multi','Multi'),tr('Équipes','Teams')][i]}</option>)}</select></label>
        <label>{tr('Sortie','Out')}<select value={filter.outMode} onChange={e=>update('outMode',e.target.value as ProFilter['outMode'])}>{(['single','double','master'] as const).map(v=><option key={v} value={v}>{v.toUpperCase()} OUT</option>)}</select></label>
        <label>{tr('Source','Source')}<select value={filter.scope} onChange={e=>update('scope',e.target.value as ProFilter['scope'])}><option value="local">LOCAL</option><option value="online">ONLINE</option></select></label>
      </div>
      <div className="xpl-options"><label><input type="checkbox" checked={filter.includeEstimated} onChange={e=>update('includeEstimated',e.target.checked)}/>{tr('Inclure les scores estimés','Include estimated scores')}</label></div>
      </details>
      <div className="xpl-window" role="group" aria-label={tr('Nombre de matchs','Number of matches')}>{[10,25,50,100].map(n=><button key={n} type="button" aria-pressed={limit===n} onClick={()=>setLimit(n)}>{n}</button>)}</div>
      <div className="xpl-options"><span>{tr('Derniers matchs compatibles · entrée simple uniquement','Latest compatible matches · straight in only')}</span><button type="button" onClick={()=>setRevision(v=>v+1)}>{tr('Actualiser','Refresh')}</button></div>
      {status==='loading'?<p role="status" className="xpl-note">{tr('Lecture de l’historique V4…','Reading History V4…')} {progress[1]>0?`${progress[0]}/${progress[1]}`:''}</p>:status==='error'?<p role="alert" className="xpl-note">{tr('Historique indisponible. Utilise Actualiser pour réessayer.','History unavailable. Use Refresh to retry.')}</p>:result&&<>
        <p className="xpl-note">{rows.length}/{limit} {tr('matchs analysés','matches analysed')} · {a.estimated} {tr('estimés','estimated')} · {result.scanned}/{result.total} {tr('archives candidates lues','candidate archives read')}{result.estimated>0?` · ${result.estimated} ${tr('estimées exclues','estimated excluded')}`:''}{result.incomplete+result.incompatible+result.failed>0?` · ${result.incomplete+result.incompatible+result.failed} ${tr('inexploitables / non compatibles','unusable / incompatible')}`:''}</p>
        {tab==='coach'&&accountProfileId===profileId&&<X01PerformanceGoalPanel key={performanceGoalKey(profileId,filter)} profileId={profileId} filter={filter} plan={plan} rows={loadedRows} scanned={result.scanned} total={result.total} failed={result.failed} lang={lang} onTrain={canTrain?(p)=>{onClose();go?.('training_mode',{modeId:'training_lab',x01PerformancePlan:p});}:undefined}/>}
        {!rows.length?<p className="xpl-note">{tr('Aucun replay terminé et compatible pour ce profil. Les matchs anciens sans replay exploitable ne sont pas remplacés par des zéros.','No completed compatible replay for this profile. Older matches without usable replay are not replaced with zeros.')}</p>:<>
          {tab==='progress'&&<>
            <div className="xpl-kpis">{kpi('AVG 3D',f(a.avg3))}{kpi('FIRST 9',f(a.first9))}{kpi(tr('Victoires','Wins'),pc(a.winRate),`${a.knownResults}/${rows.length} ${tr('résultats connus','known results')}`)}{kpi(tr('Évolution 10 vs 10','Trend 10 vs 10'),delta==null?'—':`${delta>=0?'+':''}${f(delta)}`,tr('20 matchs nécessaires','20 matches required'))}</div>
            <ProgressChart rows={rows} lang={lang} accent={accent}/>
            <div className="xpl-kpis">{kpi(tr('Moy. scoring','Scoring avg'),f(a.scoring))}{kpi(tr('Moy. finish','Finishing avg'),f(a.finishing))}{kpi(tr('Holds','Holds'),pc(a.holds))}{kpi(tr('Breaks','Breaks'),pc(a.breaks))}</div>
            {table([tr('Période','Window'),tr('Matchs','Matches'),'AVG3','FIRST 9',tr('Finish / volée','Checkout / visit')],[10,25,50,100].map(n=>{const s=aggregateProSamples((result.rows||[]).slice(0,n));return [`${n}`,s.count,f(s.avg3),f(s.first9),pc(s.checkout)];}))}
          </>}
          {tab==='records'&&<>
            <div className="xpl-kpis">{kpi(tr('Meilleure volée','Best visit'),f(a.bestVisit,0))}{kpi(tr('Meilleur finish','Best checkout'),f(a.bestCheckout,0))}{kpi('180',f(a.max180,0))}{kpi(tr('Manche la + courte','Fewest darts in leg'),f(a.bestLeg,0),tr('Données exactes · hors équipes','Exact data · excluding teams'))}</div>
            {table([tr('Record','Record'),tr('Nombre','Count')],[9,12,15,18].map((n,i)=>[`${n} darts`,a.milestones?.[i]??'—']))}
            <div className="xpl-kpis">{kpi(tr('Finish / volée','Checkout / visit'),pc(a.checkout),`${a.finishes}/${a.opportunities}`)}{kpi(tr('Doubles confirmés','Confirmed doubles'),pc(a.doubleRate),`${a.doubleSuccesses}/${a.doubleAttempts} · ${a.qualifiedMatches}/${rows.length} ${tr('matchs qualifiés','qualified matches')}`)}{kpi(tr('Sous pression','Under pressure'),pc(a.pressureRate),`${a.pressureN} ${tr('occasions','opportunities')}`)}{kpi(tr('Sans pression','Without pressure'),pc(a.freeRate),`${a.freeN} ${tr('occasions','opportunities')}`)}</div>
            <div className="xpl-kpis">{kpi(tr('Tous doubles visés','All aimed doubles'),pc(a.aimedRate),`${a.aimedSuccesses}/${a.aimedAttempts} · ${a.aimedMatches}/${rows.length} ${tr('matchs qualifiés','qualified matches')}`)}{kpi(tr('Doubles de préparation','Setup doubles'),pc(a.setupRate),`${a.setupSuccesses}/${a.setupAttempts}`)}{kpi(tr('Doubles de finition visés','Aimed finishing doubles'),pc(a.aims.finish.rate),`${a.aims.finish.successes}/${a.aims.finish.attempts}`)}{kpi(tr('Doubles observés · minimum','Observed doubles · minimum'),`${a.aims.observed.successes}/${a.aims.observed.attempts}`,`${a.aims.documented}/${a.aims.total} ${tr('parties documentées','documented matches')}`)}</div>
            <p className="xpl-note">{tr('Pression = en duel, les deux joueurs disposent d’une sortie réalisable en trois fléchettes au début de la volée. Taux par volée, pas par double. Les doubles utilisent uniquement les matchs entièrement qualifiés pour ce joueur.','Pressure = in a duel, both players have a possible three-dart checkout at the start of the visit. Per-visit rate, not double accuracy. Doubles use only fully qualified matches for this player.')}</p>
            {a.targets.some(t=>t.attempts>0)&&table([tr('Double','Double'),tr('Tent.','Att.'),tr('Réussis','Hits'),'%'],a.targets.filter(t=>t.attempts>0).map(t=>[t.target===25?'BULL50':`D${t.target}`,t.attempts,t.successes,pc(t.rate)]))}
          </>}
          {tab==='compare'&&<>
            <h3>{tr('PAR DARTSET','BY DARTSET')}</h3>{table([tr('Dartset','Dartset'),tr('Matchs','Matches'),'AVG3','FIRST 9',tr('Finish / volée','Checkout / visit')],groupProSamples(rows,'dartSet').map(g=>[dartSetNames[g.id]||g.id,g.count,f(g.avg3),f(g.first9),pc(g.checkout)]))}<p className="xpl-note">{rows.filter(r=>!r.dartSetId).length} {tr('matchs sans dartset identifié','matches without identified dartset')}</p>
            <h3>{tr('PAR ADVERSAIRE · DUEL','BY OPPONENT · DUEL')}</h3>{table([tr('Adversaire','Opponent'),tr('Matchs','Matches'),'AVG3',tr('Victoires','Wins'),tr('Finish / volée','Checkout / visit')],groupProSamples(rows,'opponent').map(g=>[g.name,g.count,f(g.avg3),pc(g.winRate),pc(g.checkout)]))}<p className="xpl-note">{tr('Regroupement par identifiant historique, pas par nom. Les adversaires non identifiés sont exclus. Ces comparaisons sont descriptives, pas causales.','Grouped by historical ID, not name. Unidentified opponents are excluded. These comparisons are descriptive, not causal.')}</p>
          </>}
          {tab==='coach'&&<>
            <h3>{tr('CONSEILS D’ENTRAÎNEMENT','TRAINING ADVICE')}</h3>
            <p className="xpl-note">{tr('Conseils locaux calculés à partir des statistiques, sans inventer de diagnostic. Les seuils sont des repères d’entraînement, pas des normes professionnelles.','Local advice based on statistics, not a diagnosis. Thresholds are training heuristics, not professional standards.')}</p>
            {plan&&<section className="xpl-performance-plan">
              <h3>AWENA · PERFORMANCE COACH</h3>
              <b>{plan.program.title}</b><p>{plan.reason}</p><small>{plan.evidence}</small>
              <p><strong>{tr('Objectif proposé','Suggested goal')} :</strong> {plan.goal}</p>
              <ol>{plan.program.exerciseIds.map(id=>{const e=TRAINING_EXERCISE_CATALOG.find(x=>x.id===id);return <li key={id}>{e?.title||id} · {e?.maxDarts} {tr('fléchettes max.','darts max.')}</li>;})}</ol>
              <p className="xpl-note">{tr('15 min indicatives · conseils fondés sur les matchs exacts uniquement.','Approx. 15 min · advice uses exact matches only.')}</p>
              <button type="button" disabled={!canTrain} onClick={()=>{if(canTrain){onClose();go?.('training_mode',{modeId:'training_lab',x01PerformancePlan:plan});}}}>{tr('OUVRIR LE PROGRAMME DANS LE CENTRE','OPEN PROGRAM IN TRAINING CENTRE')}</button>
              {!canTrain&&<p className="xpl-note">{tr('Le Centre est réservé au profil du compte actif.','Training Centre is restricted to the active account profile.')}</p>}
              {awena&&<button type="button" disabled={asking} onClick={async()=>{const version=++requestVersion.current;setAsking(true);setCoachReply('');try{const reply=await awena.ask('Explique mon programme X01 PRO',{canonicalFrench:true,speak:false,performancePlan:plan});if(version===requestVersion.current)setCoachReply(reply);}catch{if(version===requestVersion.current)setCoachReply(tr('AWENA indisponible.','AWENA unavailable.'));}finally{if(version===requestVersion.current)setAsking(false);}}}>{tr('DEMANDER À AWENA','ASK AWENA')}</button>}
              {coachReply&&<p role="status" className="xpl-advice">{coachReply}</p>}
              {lastTraining&&beforeAfter&&<><h3>{tr('AVANT / APRÈS LA DERNIÈRE SÉANCE','BEFORE / AFTER LAST SESSION')}</h3><small>{new Date(lastTraining.endedAt).toLocaleDateString()} · {lastTraining.successes}/{lastTraining.steps} {tr('exercices réussis','exercises passed')}</small>{table([tr('7 jours','7 days'),tr('Matchs','Matches'),'AVG3',tr('Finish / volée','Checkout / visit')],[[tr('Avant','Before'),beforeAfter.before.count,f(beforeAfter.before.avg3),pc(beforeAfter.before.checkout)],[tr('Après','After'),beforeAfter.after.count,f(beforeAfter.after.avg3),pc(beforeAfter.after.checkout)]])}<p className="xpl-note">{tr('Comparaison descriptive, pas une preuve de causalité. Fenêtre après potentiellement incomplète.','Descriptive comparison, not proof of causality. Post-session window may be incomplete.')}</p></>}
            </section>}
            {sectors.length>0&&<><h3>{tr('SECTEURS LES PLUS TOUCHÉS','MOST HIT SECTORS')}</h3>{table([tr('Secteur','Sector'),tr('Impacts','Hits'),tr('Triples','Triples')],sectors.map(t=>[t.sector,t.hits,t.triples]))}<p className="xpl-note">{tr('Fréquence observée, pas précision de visée : la cible voulue n’est pas connue.','Observed frequency, not aiming accuracy: intended targets are unknown.')}</p></>}
            <h3>{tr('BILAN HEBDOMADAIRE / MENSUEL','WEEKLY / MONTHLY REVIEW')}</h3>
            {table([tr('Période','Period'),tr('Matchs','Matches'),'AVG3',tr('Finish / volée','Checkout / visit')],windows.flatMap(v=>[[`${v.days} j · ${tr('actuel','current')}`,v.current.count,f(v.current.avg3),pc(v.current.checkout)],[`${v.days} j · ${tr('précédent','previous')}`,v.previous.count,f(v.previous.avg3),pc(v.previous.checkout)]]))}
            <p className="xpl-note">{tr('Sur les 100 derniers replays compatibles chargés au maximum. Périodes potentiellement partielles ; les matchs estimés sont exclus.','Based on up to the latest 100 compatible replays loaded. Periods may be partial; estimated matches excluded.')}</p>
            {a.count<5?<p className="xpl-note">{tr('Au moins cinq matchs compatibles sont nécessaires pour proposer des conseils.','At least five compatible matches are required for advice.')}</p>:advice.length?advice.map((s,i)=><div className="xpl-advice" key={i}>{s}</div>):<div className="xpl-advice">{tr('Aucun axe prioritaire ne ressort des seuils disponibles. Poursuis le suivi des performances et renseigne les tentatives de doubles.','No priority area emerges from the available thresholds. Continue tracking performance and recording double attempts.')}</div>}
          </>}
        </>}
      </>}
    </div>
    <nav className="xpl-tabs" aria-label={tr('Analyse PRO','PRO analysis')}>{(['progress','records','compare','coach'] as Tab[]).map((v,i)=><button type="button" key={v} aria-pressed={tab===v} onClick={()=>{setTab(v);if(bodyRef.current)bodyRef.current.scrollTop=0;}}>{v==='progress'?<BottomNavIcon name="stats" size={20}/>:v==='records'?<BottomNavIcon name="tournaments" size={20}/>:v==='compare'?<BottomNavIcon name="profiles" size={20}/>:<BottomNavIcon name="games" size={20}/>}<span>{[tr('ÉVOLUTION','PROGRESS'),'RECORDS',tr('COMPARER','COMPARE'),tr('CONSEILS','ADVICE')][i]}</span></button>)}</nav>
  </section></div>,document.body);
}
function ProgressChart({rows,lang,accent}:{rows:ProSample[];lang:string;accent:string}){
  const ordered=[...rows].reverse();const avgs=ordered.map(r=>3*r.points/r.darts);const max=Math.max(1,...avgs),min=Math.min(...avgs);const range=Math.max(10,max-min);
  const points=avgs.map((v,i)=>`${ordered.length===1?160:12+i*296/(ordered.length-1)},${92-(v-min)*78/range}`);
  const fr=lang.startsWith('fr');return <div className="xpl-chart"><h3>{fr?'MOYENNE 3D · MATCH PAR MATCH':'3-DART AVG · MATCH BY MATCH'}</h3><svg viewBox="0 0 320 108" role="img" aria-label={fr?'Moyennes chronologiques':'Chronological averages'}><path d="M12 14H308M12 53H308M12 92H308" stroke="#ffffff18" fill="none"/><polyline points={points.join(' ')} fill="none" stroke={accent} strokeWidth="2" strokeLinejoin="round"/>{points.map((p,i)=>{const [x,y]=p.split(',');return <circle key={i} cx={x} cy={y} r={ordered.length>50?1.5:2.7} fill={ordered[i].estimated?'#a7aab1':accent}><title>{`${new Date(ordered[i].date).toLocaleDateString()} · ${fmt(avgs[i],lang)}${ordered[i].estimated?'*':''}`}</title></circle>})}</svg><div className="xpl-chart-caption"><span>{new Date(ordered[0].date).toLocaleDateString()}</span><span>{new Date(ordered[ordered.length-1].date).toLocaleDateString()}</span></div><p className="xpl-note">{fr?'Points gris : moyenne estimée. Moyenne du dernier match :':'Grey points: estimated average. Latest match average:'} {fmt(avgs.at(-1)??null,lang)}</p></div>;
}
