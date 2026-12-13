import React from 'react';
import type { Store } from '../lib/types';
import { History } from '../lib/history';
import { getCanonicalAccountScopeId } from '../lib/canonicalAccountScope';
import { isDartsRecord } from '../lib/dartsTelemetry';
import { getDartSetById, getCanonicalDartSetId } from '../lib/dartSetsStore';
import { extractPerfectVisits, perfectProfileKey, SEGMENTS, summarizePerfectVisits, type PerfectVisit } from '../lib/perfectSegments';
import { useTheme } from '../contexts/ThemeContext';
import { useLang } from '../contexts/LangContext';
import BackDot from '../components/BackDot';
import './perfectSegments.css';

type Props={store:Store;go:(tab:any,params?:any)=>void;params?:any};
const families=['S','D','T','B'] as const;
const color=(s:string)=>s==='B25'?'#22c55e':s==='B50'?'#ef4444':s.startsWith('S')?'#a1a1aa':s.startsWith('D')?'#22d3ee':'#d946ef';
const pause=()=>new Promise<void>(resolve=>window.setTimeout(resolve,0));
export default function PerfectSegmentsPage({store,go,params}:Props){
  const {theme}=useTheme(); const {lang}=useLang();
  const L=(fr:string,en:string,es:string)=>String(lang).startsWith('fr')?fr:String(lang).startsWith('es')?es:en;
  const profiles=store.profiles||[];
  const humans=profiles.filter((p:any)=>!(p.isBot||p.bot||p.cpu||p.botLevel||p.type==='bot'||/^(bot[_:-]|cpu[_:-])/i.test(p.id)));
  const [profile,setProfile]=React.useState(()=>String(params?.profileId??store.activeProfileId??humans[0]?.id??''));
  const [family,setFamily]=React.useState<typeof families[number]>('S');
  const [mode,setMode]=React.useState(''); const [dartSet,setDartSet]=React.useState(()=>String(params?.dartSetId??''));
  const [selected,setSelected]=React.useState<string|null>(null);
  const [visits,setVisits]=React.useState<PerfectVisit[]>([]);
  const [loading,setLoading]=React.useState(true); const [error,setError]=React.useState(false);
  const [progress,setProgress]=React.useState({done:0,total:0,missing:0});
  const [revision,setRevision]=React.useState(0);
  const profileSignature=JSON.stringify(profiles.map((p:any)=>[p.id,p.name,p.isBot,p.bot,p.cpu,p.botLevel,p.aliases]));
  const scope=getCanonicalAccountScopeId();
  React.useEffect(()=>{
    let timer:number|undefined;
    const refresh=()=>{window.clearTimeout(timer);timer=window.setTimeout(()=>setRevision(v=>v+1),400);};
    window.addEventListener('dc-history-updated',refresh);window.addEventListener('dc:account-history-local-change',refresh);
    return()=>{window.clearTimeout(timer);window.removeEventListener('dc-history-updated',refresh);window.removeEventListener('dc:account-history-local-change',refresh);};
  },[]);
  React.useEffect(()=>{
    let cancelled=false;
    const current=()=>!cancelled&&getCanonicalAccountScopeId()===scope;
    setLoading(true);setError(false);setVisits([]);setProgress({done:0,total:0,missing:0});
    (async()=>{
      try{
        const headers=await History.list();if(!current())return;
        const rows=headers.filter(r=>r.status==='finished'&&(!r.sport||isDartsRecord(r)));
        let missing=0; const result:PerfectVisit[]=[];const seen=new Set<string>();
        setProgress({done:0,total:rows.length,missing:0});
        for(const [i,row] of rows.entries()){
          if(!current())return;
          try{
            const full=await History.getCanonicalV4(row.id);if(!current())return;
            if(!full)missing++;
            else if(isDartsRecord(full)) {const id=String(full.matchId??full.sessionId??full.id);if(!seen.has(id)){seen.add(id);const items=extractPerfectVisits(full,profiles);if(!items.length)missing++;result.push(...items);}}
          }catch{missing++;}
          if((i+1)%5===0||i+1===rows.length){if(!current())return;setProgress({done:i+1,total:rows.length,missing});await pause();}
        }
        if(current())setVisits(result);
      }catch{if(current())setError(true);}
      finally{if(current())setLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[scope,profileSignature,revision]);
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
    else if(params?.returnTo==='training')go('training',{section:'free'});
    else go('stats');
  };
  const stats=summarizePerfectVisits(filtered);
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
        <button type="button" className="ps-training-link" disabled={!picked||loading||error} onClick={()=>go('training_perfect_segments',{profileId:profile,dartSetId:selectedSet==='__unassigned__'?'':selectedSet,variant:'collection',returnTo:'stats',statsReturnTo:params?.returnTo})}>🎯 {L('ENTRAÎNER MA COLLECTION','TRAIN MY COLLECTION','ENTRENAR MI COLECCIÓN')}</button>
        <nav className="ps-families" aria-label={L('Familles','Families','Familias')}>{families.map(f=><button type="button" key={f} onClick={()=>{setFamily(f);setSelected(null);}} aria-pressed={family===f} style={{'--ps-family':color(f==='B'?'B25':f)} as React.CSSProperties}><span>{familyLabel(f)}</span><b>{loading||error?'—':`${familyClosed(f)}/${f==='B'?2:20}`}</b></button>)}</nav>
        <div className="ps-note" role="status">{loading?`${L('Analyse de l’historique','Reading history','Analizando historial')} ${progress.done}/${progress.total}`:error?L('Lecture impossible. Actualise pour réessayer.','Could not read history. Refresh to retry.','Error de lectura. Actualiza para reintentar.'):!picked?L('Sélectionne un profil local.','Select a local profile.','Selecciona un perfil local.'):L(`${stats.observed} volées de 3 fléchettes exactes analysées.`,` ${stats.observed} exact three-dart visits analysed.`,`${stats.observed} tiradas exactas analizadas.`)}</div>
      </aside>
      <main className="ps-main" aria-busy={loading}><div className="ps-main-title"><b>{familyLabel(family).toUpperCase()}</b><small>{L('Nombre de réussites','Number of successes','Número de aciertos')}</small></div>
        <div className={`ps-grid ${family==='B'?'ps-bulls':''}`}>{segmentList.map(s=>{const n=stats.segments[s]!.count;return <button type="button" disabled={loading||error||!picked} className={n?'ps-segment ps-closed':'ps-segment'} key={s} onClick={()=>setSelected(s)} style={{'--ps-segment':color(s)} as React.CSSProperties}><span>{segmentLabel(s)}</span><strong>{loading||error?'—':n}</strong></button>;})}</div>
        <div className="ps-note">{L('Une volée = 3 impacts sur le même segment. Les scores globaux, bots et données non vérifiables sont exclus.','A visit = 3 hits on the same segment. Total scores, bots and unverifiable data are excluded.','Una tirada = 3 impactos en el mismo segmento. Se excluyen puntuaciones globales, bots y datos no verificables.')} {!loading&&progress.missing>0&&L(`${progress.missing} parties sans volée exploitable ou non lues.`,`${progress.missing} matches without usable visits or not read.`,`${progress.missing} partidas sin tiradas utilizables o no leídas.`)}</div>
      </main>
    </div>
    {selected&&detail&&<div className="ps-overlay" onClick={()=>setSelected(null)}><section role="dialog" aria-modal="true" aria-label={segmentLabel(selected)} className="ps-dialog" onClick={e=>e.stopPropagation()}><header><h2 style={{color:color(selected)}}>{segmentLabel(selected)}</h2><button className="ps-icon" type="button" onClick={()=>setSelected(null)} aria-label={L('Fermer','Close','Cerrar')}>×</button></header><strong className="ps-detail-count">{detail.count}</strong><p>{L('Volées parfaites','Perfect visits','Tiradas perfectas')}</p><dl><dt>{L('Première réussite enregistrée','First recorded success','Primer acierto registrado')}</dt><dd>{date(detail.first)}</dd><dt>{L('Dernière réussite enregistrée','Last recorded success','Último acierto registrado')}</dt><dd>{date(detail.last)}</dd><dt>{L('Part des volées exactes','Share of exact visits','Proporción de tiradas exactas')}</dt><dd>{stats.observed?(detail.count/stats.observed*100).toFixed(2)+'%':'—'}</dd></dl></section></div>}
  </section>;
}
