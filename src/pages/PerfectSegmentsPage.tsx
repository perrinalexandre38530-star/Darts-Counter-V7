import { perfectSegmentsSources } from '../lib/perfectSegmentsSources';
import * as React from 'react';
import type { Store } from '../lib/types';
import { getCanonicalAccountScopeId } from '../lib/canonicalAccountScope';
import { readPerfectHistory, PERFECT_HISTORY_EVENTS } from '../lib/perfectSegmentsHistory';
import { getDartSetById, getCanonicalDartSetId } from '../lib/dartSetsStore';
import { perfectProfileKey, SEGMENTS, summarizePerfectVisits, type PerfectVisit } from '../lib/perfectSegments';
import { MASTERY_LEVELS, masteryIndex, masterySummary, comparisonRows } from '../lib/perfectSegmentsMastery';
import { useTheme } from '../contexts/ThemeContext';
import { useLang } from '../contexts/LangContext';
import BackDot from '../components/BackDot';
import './perfectSegments.css';

type Props={store:Store;go:(tab:any,params?:any)=>void;params?:any};
const families=['S','D','T','B'] as const;
const color=(s:string)=>s==='B25'?'#22c55e':s==='B50'?'#ef4444':s.startsWith('S')?'#a1a1aa':s.startsWith('D')?'#22d3ee':'#d946ef';
export default function PerfectSegmentsPage({store,go,params}:Props){
  const {theme}=useTheme(); const {lang}=useLang();
  const L=(fr:string,en:string,es:string)=>String(lang).startsWith('fr')?fr:String(lang).startsWith('es')?es:en;
  const profiles=store.profiles||[];
  const humans=profiles.filter((p:any)=>!(p.isBot||p.bot||p.cpu||p.botLevel||p.type==='bot'||p.kind==='bot'||/^(bot[_:-]|cpu[_:-])/i.test(p.id)));
  const [profile,setProfile]=React.useState(()=>String(params?.profileId??store.activeProfileId??humans[0]?.id??''));
  const [family,setFamily]=React.useState<typeof families[number]>('S');
  const [mode,setMode]=React.useState(''); const [dartSet,setDartSet]=React.useState(()=>String(params?.dartSetId??''));
  const [panel,setPanel]=React.useState<'mastery'|'compare'|null>(null);
  const [comparisonPage,setComparisonPage]=React.useState(0);
  const [selected,setSelected]=React.useState<string|null>(null);
  const [snapshot,setSnapshot]=React.useState<{scope:string|null;visits:PerfectVisit[]}>({scope:getCanonicalAccountScopeId(),visits:[]});
  const [loading,setLoading]=React.useState(true); const [error,setError]=React.useState(false);
  const [progress,setProgress]=React.useState({done:0,total:0,missing:0,unread:0});
  const [revision,setRevision]=React.useState(0);
 const generation=React.useRef(0);
  const profileSignature=JSON.stringify(profiles.map((p:any)=>[p.id,p.name,p.isBot,p.bot,p.cpu,p.botLevel,p.type,p.kind,p.aliases]));
  const scope=getCanonicalAccountScopeId();
  const visits=React.useMemo(()=>snapshot.scope===scope?snapshot.visits:[],[snapshot,scope]);
  React.useEffect(()=>{
    let timer:number|undefined;
    const refresh=()=>{generation.current++;setLoading(true);window.clearTimeout(timer);timer=window.setTimeout(()=>setRevision(v=>v+1),500);};
    PERFECT_HISTORY_EVENTS.forEach(e=>window.addEventListener(e,refresh));
    return()=>{window.clearTimeout(timer);PERFECT_HISTORY_EVENTS.forEach(e=>window.removeEventListener(e,refresh));};
  },[]);
  React.useEffect(()=>{
    let cancelled=false;
    const run=generation.current;
    const current=()=>!cancelled&&generation.current===run&&getCanonicalAccountScopeId()===scope;
    setLoading(true);setError(false);setSnapshot({scope,visits:[]});setProgress({done:0,total:0,missing:0,unread:0});
    (async()=>{
      try{
        const result=await readPerfectHistory(perfectSegmentsSources,profiles,current,setProgress);
        if(current()&&result)setSnapshot({scope,visits:result.visits});
      }catch{if(current())setError(true);}
      finally{if(current())setLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[scope,profileSignature,revision]);
  React.useEffect(()=>{
    // Account restore can replace a player's historical ID by its validated alias.
    if(humans.some(p=>String(p.id)===profile))return;
    const candidates=humans.filter(p=>perfectSegmentsSources.resolveProfileId(String(p.id))===perfectSegmentsSources.resolveProfileId(profile)||(Array.isArray((p as any).aliases)&&(p as any).aliases.includes(profile)));
    if(candidates.length===1)setProfile(String(candidates[0]!.id));
    else if(!profile&&store.activeProfileId&&humans.some(p=>p.id===store.activeProfileId))setProfile(String(store.activeProfileId));
  },[profileSignature,profile,store.activeProfileId]);
  const picked=humans.find(p=>p.id===profile); const key=picked?perfectProfileKey(picked):'';
  const own=React.useMemo(()=>visits.filter(v=>v.key===key),[visits,key]);
  const modes=Array.from(new Set(own.map(v=>v.mode))).sort();
  const setKey=React.useCallback((id:string)=>id ? (getCanonicalDartSetId(id,profile)||id) : '',[profile]);
  const setKeys=React.useMemo(()=>new Map(Array.from(new Set(own.map(v=>v.dartSetId).filter(Boolean))).map(id=>[id,setKey(id)])),[own,setKey]);
  const selectedSet=dartSet==='__unassigned__'?dartSet:setKey(dartSet);
  const sets=Array.from(new Set([...setKeys.values(),...(selectedSet&&selectedSet!=='__unassigned__'?[selectedSet]:[])])).sort();
  const filtered=own.filter(v=>(!mode||mode===v.mode)&&(!selectedSet||(selectedSet==='__unassigned__'?!v.dartSetId:setKeys.get(v.dartSetId)===selectedSet)));
  const back=()=>{
    if(params?.returnTo==='profile')go('profiles',{view:'me'});
    else if(params?.returnTo==='localProfile')go('profiles',{view:'locals'});
    else if(params?.returnTo==='dartsets'||params?.returnTo==='dashboard')go('statsHub',{tab:'stats',mode:'locals',initialPlayerId:profile,playerId:profile,initialStatsSubTab:params.returnTo});
    else if(params?.returnTo==='perfectChallenge')go('challenge_perfect_segments',{profileId:profile,dartSetId:selectedSet==='__unassigned__'?'':selectedSet,challenge:params?.challenge,challengeReturn:params?.challengeReturn});
    else if(params?.returnTo==='academy')go('training_mode',{modeId:'training_lab',academyPerfect:true});
    else if(params?.returnTo==='training')go('training',{section:'free'});
    else go('stats');
  };
  const stats=summarizePerfectVisits(filtered);
  const mastery=masterySummary(stats);
  const levelName=(i:number)=>{const l=MASTERY_LEVELS[i]!;return L(l.fr,l.en,l.es);};
  const comparisons=React.useMemo(()=>panel==='compare'?comparisonRows(visits,humans):[],[panel,visits,profileSignature]);
  const segmentList=SEGMENTS.filter(s=>s.startsWith(family));
  const familyClosed=(f:string)=>SEGMENTS.filter(s=>s.startsWith(f)&&stats.segments[s]!.count>0).length;
  const date=(n:number)=>n?new Date(n).toLocaleDateString(String(lang)||'fr'):'—';
  const detail=selected?stats.segments[selected]:null;
  const familyLabel=(f:string)=>f==='S'?L('Simples','Singles','Simples'):f==='D'?L('Doubles','Doubles','Dobles'):f==='T'?L('Triples','Triples','Triples'):'Bulls';
  const segmentLabel=(s:string)=>s==='B25'?'½ BULL':s==='B50'?'BULL':s;
  return <section className="mss-perfect" style={{'--ps-accent':theme.primary,'--ps-card':theme.card,'--ps-border':theme.borderSoft,'--ps-text':theme.text,'--ps-muted':theme.textSoft} as React.CSSProperties}>
    <header className="ps-header"><BackDot onClick={back}/><div><h1>PERFECT SEGMENTS</h1><small>{L('Collection de précision · 3 fléchettes identiques','Precision collection · 3 identical darts','Colección de precisión · 3 dardos iguales')}</small></div><button type="button" className="ps-icon" aria-label={L('Actualiser','Refresh','Actualizar')} onClick={()=>setRevision(v=>v+1)} disabled={loading}>↻</button></header>
    <div className="ps-layout">
      <aside className="ps-sidebar">
        <label className="ps-label">{L('Joueur','Player','Jugador')}<select value={profile} onChange={e=>{setProfile(e.target.value);setMode('');setDartSet('');setSelected(null);}}><option value="">{L('Choisir un profil','Select a profile','Seleccionar perfil')}</option>{humans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <div className="ps-counters"><div><strong>{loading||error?'—':`${stats.closed}/62`}</strong><small>{L('Segments','Segments','Segmentos')}</small></div><div><strong>{loading||error?'—':stats.total}</strong><small>{L('Volées parfaites','Perfect visits','Tiradas perfectas')}</small></div><div><strong>{loading||error?'—':`${Math.round(stats.closed/62*100)}%`}</strong><small>{L('Collection','Collection','Colección')}</small></div></div>
        <div className="ps-progress" role="progressbar" aria-label="Collection" aria-valuenow={stats.closed} aria-valuemax={62}><i style={{width:`${stats.closed/62*100}%`}}/></div>
        <div className="ps-filters"><label className="ps-label">{L('Mode','Mode','Modo')}<select value={mode} onChange={e=>setMode(e.target.value)}><option value="">{L('Tous','All','Todos')}</option>{modes.map(m=><option key={m} value={m}>{m.toUpperCase()}</option>)}</select></label><label className="ps-label">Dartset<select value={selectedSet} onChange={e=>setDartSet(e.target.value)}><option value="">{L('Tous','All','Todos')}</option><option value="__unassigned__">{L('Non renseigné','Not recorded','No registrado')}</option>{sets.map(s=><option key={s} value={s}>{getDartSetById(s)?.name || s}</option>)}</select></label></div>
        <button type="button" className="ps-training-link" disabled={!picked||loading||error||progress.unread>0} onClick={()=>go('training_perfect_segments',{profileId:profile,dartSetId:selectedSet==='__unassigned__'?'':selectedSet,variant:'collection',returnTo:'stats',statsReturnTo:params?.returnTo})}>🎯 {L('ENTRAÎNER MA COLLECTION','TRAIN MY COLLECTION','ENTRENAR MI COLECCIÓN')}</button>
        <div className="ps-tools"><button className="ps-training-link" disabled={loading||error||!picked} onClick={()=>setPanel('mastery')}>◇ {L('MÉDAILLES','MEDALS','MEDALLAS')} {mastery.earned}/{mastery.possible}</button><button className="ps-training-link" disabled={loading||error} onClick={()=>{setComparisonPage(0);setPanel('compare');}}>⇄ {L('COMPARER','COMPARE','COMPARAR')}</button></div>
        <nav className="ps-families" aria-label={L('Familles','Families','Familias')}>{families.map(f=><button type="button" key={f} onClick={()=>{setFamily(f);setSelected(null);}} aria-pressed={family===f} style={{'--ps-family':color(f==='B'?'B25':f)} as React.CSSProperties}><span>{familyLabel(f)}</span><b>{loading||error?'—':`${familyClosed(f)}/${f==='B'?2:20}`}</b></button>)}</nav>
        <div className="ps-note" role="status">{loading?`${L('Analyse parties + entraînements','Reading matches + training','Analizando partidas + entrenamiento')} ${progress.done}/${progress.total}`:error?L('Lecture impossible. Actualise pour réessayer.','Could not read history. Refresh to retry.','Error de lectura. Actualiza para reintentar.'):!picked?L('Sélectionne un profil local.','Select a local profile.','Selecciona un perfil local.'):L(`${stats.observed} volées de 3 fléchettes exactes analysées.`,` ${stats.observed} exact three-dart visits analysed.`,`${stats.observed} tiradas exactas analizadas.`)}</div>
      </aside>
      <main className="ps-main" aria-busy={loading}><div className="ps-main-title"><b>{familyLabel(family).toUpperCase()}</b><small>{L('Nombre de réussites','Number of successes','Número de aciertos')}</small></div>
        <div className={`ps-grid ${family==='B'?'ps-bulls':''}`}>{segmentList.map(s=>{const n=stats.segments[s]!.count;return <button type="button" disabled={loading||error||!picked} className={n?'ps-segment ps-closed':'ps-segment'} key={s} onClick={()=>setSelected(s)} style={{'--ps-segment':color(s)} as React.CSSProperties}><span>{segmentLabel(s)}</span><strong>{loading||error?'—':n}</strong>{!loading&&!error&&n>0&&<small className="ps-medal" style={{color:MASTERY_LEVELS[masteryIndex(n)]!.color}}>{MASTERY_LEVELS[masteryIndex(n)]!.mark} {levelName(masteryIndex(n))}</small>}</button>;})}</div>
        <div className="ps-note">{L('Une volée = 3 impacts sur le même segment. Les scores globaux, bots et données non vérifiables sont exclus.','A visit = 3 hits on the same segment. Total scores, bots and unverifiable data are excluded.','Una tirada = 3 impactos en el mismo segmento. Se excluyen puntuaciones globales, bots y datos no verificables.')} {!loading&&progress.missing>0&&L(`${progress.missing} parties ou séances sans volée exploitable ou non lues.`,`${progress.missing} matches or sessions without usable visits or not read.`,`${progress.missing} partidas o sesiones sin tiradas utilizables o no leídas.`)}</div>
      </main>
    </div>
    {panel&&<div className="ps-overlay" onClick={()=>setPanel(null)}><section role="dialog" aria-modal="true" className="ps-dialog ps-extra-dialog" onClick={e=>e.stopPropagation()}><header><h2>{panel==='mastery'?L('Distinctions','Achievements','Distinciones'):L('Comparaison locale','Local comparison','Comparación local')}</h2><button className="ps-icon" onClick={()=>setPanel(null)} aria-label={L('Fermer','Close','Cerrar')}>×</button></header>{loading||error?<p>{loading?'…':L('Historique indisponible','History unavailable','Historial no disponible')}</p>:panel==='mastery'?<><p>{mastery.earned}/{mastery.possible} · {L('Paliers individuels acquis','Individual tiers earned','Niveles individuales obtenidos')}</p><small>{L('Les filtres actifs s’appliquent. Un palier collectif exige tous les segments de la famille.','Active filters apply. A family tier requires every segment.','Se aplican los filtros activos. Un nivel colectivo requiere todos los segmentos.')}</small>{mastery.families.map(f=><div className="ps-master-family" key={f.family}><b>{f.family==='ALL'?'PERFECT 62':familyLabel(f.family)} · <span style={{color:MASTERY_LEVELS[f.level]!.color}}>{levelName(f.level)}</span></b><div className="ps-tiers">{f.tiers.map((n,i)=><span key={i} style={{color:MASTERY_LEVELS[i+1]!.color}}>{MASTERY_LEVELS[i+1]!.mark} {n}/{f.size}</span>)}</div></div>)}</>:<><small>{L('Tous modes et dartsets · historique et entraînements synchronisés sur cet appareil.','All modes and dartsets · history and training synced on this device.','Todos los modos y dartsets · historial y entrenamiento sincronizados en este dispositivo.')}</small>{progress.missing>0&&<p>{L('Historique partiellement exploitable.','History partially usable.','Historial parcialmente utilizable.')}</p>}{comparisons.slice(comparisonPage*5,comparisonPage*5+5).map(r=><div className="ps-master-family" key={r.id}><b>{r.name}</b><div className="ps-compare-values"><span>{r.stats.closed}/62</span><span>{r.stats.total} {L('parfaites','perfect','perfectas')}</span><span>{r.rate===null?'—':(r.rate*100).toFixed(1)+'%'}</span><span>◇ {r.medals}</span></div></div>)}<div className="ps-tools"><button className="ps-training-link" disabled={comparisonPage===0} onClick={()=>setComparisonPage(p=>p-1)}>‹</button><button className="ps-training-link" disabled={(comparisonPage+1)*5>=comparisons.length} onClick={()=>setComparisonPage(p=>p+1)}>›</button></div></>}</section></div>}
    {selected&&detail&&<div className="ps-overlay" onClick={()=>setSelected(null)}><section role="dialog" aria-modal="true" aria-label={segmentLabel(selected)} className="ps-dialog" onClick={e=>e.stopPropagation()}><header><h2 style={{color:color(selected)}}>{segmentLabel(selected)}</h2><button className="ps-icon" type="button" onClick={()=>setSelected(null)} aria-label={L('Fermer','Close','Cerrar')}>×</button></header><strong className="ps-detail-count">{detail.count}</strong><p>{L('Volées parfaites','Perfect visits','Tiradas perfectas')}</p><p style={{color:MASTERY_LEVELS[masteryIndex(detail.count)]!.color}}>{levelName(masteryIndex(detail.count))}</p><div className="ps-tiers">{MASTERY_LEVELS.slice(1).map((l,i)=><span key={l.min} style={{color:l.color,opacity:detail.count>=l.min?1:.45}}>{detail.count>=l.min?'✓':'○'} {levelName(i+1)} · {l.min}</span>)}</div><dl><dt>{L('Première réussite enregistrée','First recorded success','Primer acierto registrado')}</dt><dd>{date(detail.first)}</dd><dt>{L('Dernière réussite enregistrée','Last recorded success','Último acierto registrado')}</dt><dd>{date(detail.last)}</dd><dt>{L('Part des volées exactes','Share of exact visits','Proporción de tiradas exactas')}</dt><dd>{stats.observed?(detail.count/stats.observed*100).toFixed(2)+'%':'—'}</dd></dl></section></div>}
  </section>;
}
