import X01DoubleAimPicker from "./X01DoubleAimPicker";
import { buildX01FinishPressure, type FinishCounts } from "../lib/x01FinishPressure";
import React from 'react';
import { X01RoundTable } from './X01RoundTable';
import X01PagedContent, { chunks } from './X01PagedContent';
import { x01PlayerColors } from '../lib/x01v3/x01PlayerColors';
import './X01FloatingPremium.css';
import { createPortal } from 'react-dom';
import type { X01ConfigV3, X01MatchStateV3, X01PlayerV3 } from '../types/x01v3';
import {
  buildFloatingStats,
  summarizeFloatingVisits,
  isEstimatedX01Visit,
  summarizeOpeningNine,
  buildFloatingRanking,
  filterFloatingLog,
  summarizeLegPerformance,

  summarizeDoubleAttempts, summarizeAimedDoubles, getDraftAimedDoubles,
  summarizeHoldBreak,
  summarizeProPerformance,
  type LiveRankInput,
  type StatsDart,
  type StatsVisit,
  type StatsSide,
} from '../lib/x01FloatingStats';
import './X01ProVisual.css';
import SectorHeatmap from './MssSectorHeatmap';
import { buildX01ProMatchReport } from '../lib/x01ProMatchReport';
import X01ProReportPanel from './X01ProReportPanel';
import { BottomNavIcon } from './BottomNav';
import { MSS_HIT } from '../lib/mssVisualCharter';
import ShoveFloatingHeader from './ShoveFloatingHeader';
import tickerX01 from '../assets/tickers/ticker_x01.png';

type Tab = 'legs' | 'match' | 'finish' | 'hits';
export type X01InfoPanel = 'stats' | 'ranking' | 'log';
type Summary = ReturnType<typeof summarizeFloatingVisits>;
type StatRow = { label: string; comparison?: 'low' | 'high' | 'none'; get: (s: Summary, i: number) => React.ReactNode };

const words = {
  fr: {
    title: 'STATISTIQUES X01',
    legs: 'MANCHES',
    match: 'MATCH',
    finish: 'FINISH',
    hits: 'IMPACTS',
    close: 'Fermer',
    leg: 'Manche',
    set: 'Set',
    current: 'En cours',
    winner: 'Vainqueur',
    empty: 'Aucune volée validée.',
    remaining: 'RESTE',
    average: 'Moy. 3D',
    opening: 'Moy. 9 premières fléchettes',
    visit: 'Volée',
    points: 'Points validés',
    darts: 'Fléchettes',
    visits: 'Volées',
    best: 'Meilleure volée',
    bestFinish: 'Meilleur finish',
    bust: 'BUST',
    finishes: 'Sorties réussies',
    chances: 'Volées avec finish possible',
    rate: 'Réussite par volée',
    whole: 'Tout le match',
    selected: 'Manche sélectionnée',
    known: 'Impacts renseignés',
    missing:
      'Impacts fictifs (score total ou fléchettes ajoutées automatiquement) exclus des impacts réels. Le nombre de fléchettes et la moyenne peuvent être estimés.',
    incomplete:
      'Replay incomplet ou non concordant avec le score moteur : données disponibles uniquement.',
    detail: 'Détail de la volée',
    scoreOnly: 'Saisie par score total',
    before: 'Avant',
    after: 'Après',
    first: 'Premier à finir',
    legWins: 'Premiers finishes par manche',
    sets: 'Sets joués',
    miss: 'MISS',
    prev: 'Manche précédente',
    next: 'Manche suivante',
    all: 'Toutes les volées validées',
    scope: 'Périmètre',
    player: 'Joueur',
    finishNote:
      'Taux par volée commencée sur une sortie possible, pas un taux de réussite au double.',
    noHits: 'Aucun impact réel renseigné.',
    navigation: 'Navigation',
    selectedLeg: 'Manche sélectionnée',
  },
  en: {
    title: 'X01 STATISTICS',
    legs: 'LEGS',
    match: 'MATCH',
    finish: 'FINISH',
    hits: 'HITS',
    close: 'Close',
    leg: 'Leg',
    set: 'Set',
    current: 'In progress',
    winner: 'Winner',
    empty: 'No completed visits.',
    remaining: 'LEFT',
    average: '3-dart avg',
    opening: 'First 9 average',
    visit: 'Visit',
    points: 'Points scored',
    darts: 'Darts',
    visits: 'Visits',
    best: 'Best visit',
    bestFinish: 'Best finish',
    bust: 'BUST',
    finishes: 'Checkouts',
    chances: 'Finishable visits',
    rate: 'Checkout per visit',
    whole: 'Whole match',
    selected: 'Selected leg',
    known: 'Known hits',
    missing:
      'Synthetic hits (total-score entries or auto-filled darts) excluded from actual impacts. Dart counts and averages may be estimated.',
    incomplete:
      'Replay incomplete or inconsistent with engine score: available data only.',
    detail: 'Visit details',
    scoreOnly: 'Total-score entry',
    before: 'Before',
    after: 'After',
    first: 'First to finish',
    legWins: 'First finishes per leg',
    sets: 'Sets played',
    miss: 'MISS',
    prev: 'Previous leg',
    next: 'Next leg',
    all: 'All completed visits',
    scope: 'Scope',
    player: 'Player',
    finishNote:
      'Rate per visit starting on a possible checkout, not double-hit accuracy.',
    noHits: 'No actual hit data.',
    navigation: 'Navigation',
    selectedLeg: 'Selected leg',
  },
} as const;

const fmt = (n: number | null, decimal = false) =>
  n == null ? '—' : decimal ? n.toFixed(2) : String(n);


function parseStatNumber(value: React.ReactNode): number {
  if (typeof value === 'number') return value;
  const cleaned = String(value ?? '')
    .replace(/%/g, '')
    .replace(/,/g, '.')
    .replace(/[^0-9.\-]/g, '')
    .trim();
  if (!cleaned) return Number.NaN;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function isLowBetterRow(label: string): boolean {
  const l = String(label || '').toLowerCase();
  return l.includes('bust') || l.includes('miss') || l.includes('manche gagnée la plus courte') || l.includes('fewest darts') || l.includes('fl. / manche') || l.includes('darts / won leg');
}

function SymbolIcon({ tab }: { tab: Tab | 'close' | 'prev' | 'next' }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {tab === 'legs' ? (
        <>
          <path d="M8 5h13M8 12h13M8 19h13" />
          <path d="M3 4v2M3 11v2M3 18v2" />
        </>
      ) : tab === 'match' ? (
        <>
          <path d="M3 3v18h18M7 17v-5M12 17V8M17 17V4" />
        </>
      ) : tab === 'finish' ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1" />
        </>
      ) : tab === 'hits' ? (
        <>
          <path d="m4 20 12-12M14 4l6 6M15 5l5-2 1 5-2 3M4 20l4-1-3-3z" />
        </>
      ) : tab === 'close' ? (
        <path d="m6 6 12 12M18 6 6 18" />
      ) : tab === 'prev' ? (
        <path d="m15 5-7 7 7 7" />
      ) : (
        <path d="m9 5 7 7-7 7" />
      )}
    </svg>
  );
}

export function X01GameTools({
  accent,
  open,
  onOpen,
  lang,
}: {
  accent: string;
  open: X01InfoPanel | null;
  onOpen: (panel: X01InfoPanel) => void;
  lang: string;
}) {
  const fr = lang.toLowerCase().startsWith('fr');
  return (
    <div className="mss-x01-game-tools">
      {(['stats', 'ranking', 'log'] as X01InfoPanel[]).map((panel) => (
        <button
          key={panel}
          type="button"
          className="mss-x01-stats-trigger"
          style={{ color: accent, '--x01-stats-accent': accent } as React.CSSProperties}
          onClick={() => onOpen(panel)}
          aria-label={`${panel === 'ranking' ? (fr ? 'CLASSEMENT' : 'RANKING') : panel.toUpperCase()} X01`}
          aria-haspopup="dialog"
          aria-expanded={open === panel}
        >
          {panel === 'stats' ? (
            <BottomNavIcon name="stats" size={19} />
          ) : panel === 'ranking' ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M7 3h10v5a5 5 0 0 1-10 0zM7 5H3v2a4 4 0 0 0 5 4M17 5h4v2a4 4 0 0 1-5 4M12 13v5m-5 3h10m-8-3h6" />
            </svg>
          ) : (
            <SymbolIcon tab="legs" />
          )}
          <span>{panel === 'ranking' ? (fr ? 'CLASSEMENT' : 'RANKING') : panel.toUpperCase()}</span>
        </button>
      ))}
    </div>
  );
}

function Hit({ dart }: { dart: StatsDart }) {
  const { segment: s, multiplier: m } = dart;
  const kind = !s || !m ? 'miss' : s === 25 ? (m === 2 ? 'dbull' : 'bull') : m === 3 ? 't' : m === 2 ? 'd' : 's';
  return (
    <span className={`xfs-hit ${kind}`}>
      {kind === 'miss'
        ? 'MISS'
        : kind === 'dbull'
          ? 'BULL50'
          : kind === 'bull'
            ? 'BULL25'
            : `${kind.toUpperCase()}${s}`}
    </span>
  );
}

/** Optional, compact controls in the gameplay action area (not the keypad). */
export function X01DraftDoubleTools({accent,lang,candidates,onIntent}: {
  accent:string;lang:string;
  candidates: {index:number;target:number;intent:boolean|undefined;hit:StatsDart}[];
  onIntent:(index:number,intent:boolean|undefined)=>void;
}) {
  const fr=String(lang).toLowerCase().startsWith('fr');
  const unknown=candidates.filter(d=>d.intent===undefined).length;
  const [open,setOpen]=React.useState(false);
  const trigger=React.useRef<HTMLButtonElement>(null);
  const dialog=React.useRef<HTMLDivElement>(null);
  React.useEffect(()=>{
    if (!open) return;
    dialog.current?.querySelector('button')?.focus();
    const handler=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);}
      if(e.key==='Tab') {const buttons=Array.from(dialog.current?.querySelectorAll('button')||[]);if(!buttons.length)return;if(e.shiftKey&&document.activeElement===buttons[0]){e.preventDefault();buttons[buttons.length-1].focus();}else if(!e.shiftKey&&document.activeElement===buttons[buttons.length-1]){e.preventDefault();buttons[0].focus();}}
    };
    document.addEventListener('keydown',handler,true);
    return ()=>{document.removeEventListener('keydown',handler,true);trigger.current?.focus();};
  },[open]);
  const style={'--xfs-accent':accent,'--xfs-s':MSS_HIT.simple,'--xfs-d':MSS_HIT.double,'--xfs-t':MSS_HIT.triple,'--xfs-miss':MSS_HIT.miss,'--xfs-bull':MSS_HIT.bull,'--xfs-dbull':MSS_HIT.dbull} as React.CSSProperties;
  return <>
    <button ref={trigger} type="button" className="xfs-draft-trigger" style={style} aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}><SymbolIcon tab="finish"/><strong>DOUBLES</strong><span>{unknown ? `${unknown} ${fr?'à qualifier':'unclassified'}` : (fr?'Qualifiés':'Confirmed')}</span></button>
    {open&&createPortal(<div className="xfs-backdrop" onClick={e=>e.target===e.currentTarget&&setOpen(false)}><div ref={dialog} className="xfs-draft-dialog" role="dialog" aria-modal="true" aria-label={fr?'Doubles de finition':'Finishing doubles'} style={style}>
      <header><strong>{fr?'DOUBLES DE FINITION':'FINISHING DOUBLES'}</strong><button type="button" aria-label={fr?'Fermer':'Close'} onClick={()=>setOpen(false)}><SymbolIcon tab="close"/></button></header>
      <div className="xfs-draft-content"><small>{fr?'Facultatif · double visé pour finir ?':'Optional · aiming at the finishing double?'}</small>
      {candidates.map(d=><div className="xfs-draft-row" key={d.index}>
        <span>#{d.index+1} · {d.target===25?'BULL50':`D${d.target}`} <Hit dart={d.hit}/></span>
        <div className="xfs-draft-choices">{([true,false,undefined] as const).map((intent,i)=><button type="button" key={i} aria-pressed={d.intent===intent} aria-label={`${fr?'Fléchette':'Dart'} ${d.index+1}: ${i===0?(fr?'Double visé':'Double aimed'):i===1?(fr?'Non visé':'Not aimed'):(fr?'Inconnu':'Unknown')}`} onClick={()=>onIntent(d.index,intent)}>{i===0?(fr?'Visé':'Aimed'):i===1?(fr?'Non':'No'):'?'}</button>)}</div>
      </div>)}<button className="xfs-draft-done" type="button" onClick={()=>setOpen(false)}>{fr?'RETOUR AU JEU':'BACK TO GAME'}</button></div>
    </div></div>,document.body)}
  </>;
}

function ProgressionChart({values,label}:{values:number[];label:string}) {
  if (!values.length) return <p className="xfs-empty">—</p>;
  const max=Math.max(10,Math.ceil(Math.max(...values)/10)*10);
  const x=(i:number)=>28+i*276/Math.max(1,values.length-1);
  const y=(v:number)=>112-92*v/max;
  return <div className="xfs-pro-chart"><svg viewBox="0 0 320 140" role="img" aria-label={label}>
    {[0,.5,1].map(r=><g key={r}><line x1="28" x2="304" y1={y(max*r)} y2={y(max*r)} stroke="#ffffff20"/><text x="23" y={y(max*r)+3} textAnchor="end" fill="#aeb3be" fontSize="9">{max*r}</text></g>)}
    <polyline points={values.map((v,i)=>`${x(i)},${y(v)}`).join(' ')} fill="none" stroke="var(--xfs-side,var(--xfs-accent))" strokeWidth="2" strokeLinejoin="round"/>
    <circle cx={x(values.length-1)} cy={y(values[values.length-1])} r="3" fill="var(--xfs-accent)"/>
    <text x="28" y="130" fill="#aeb3be" fontSize="9">1</text><text x="304" y="130" textAnchor="end" fill="#aeb3be" fontSize="9">{values.length}</text>
  </svg><strong>{values[values.length-1].toFixed(2)}</strong><small>{label}</small></div>;
}


type Props = {
  config: X01ConfigV3;
  avatars?: Record<string, { avatarDataUrl?: string | null }>;
  state: X01MatchStateV3;
  raw: any[];
  parse: (d: any) => StatsDart;
  accent: string;
  lang: string;
  onClose: () => void;
  onDoubleIntent?: (rawIndex: number, aim:number|null|undefined) => void;
  panel: X01InfoPanel;
  liveRanking: LiveRankInput[];
};

export default function X01FloatingStats({
  config,
  avatars,
  state,
  raw,
  parse,
  accent,
  lang,
  onClose,
  onDoubleIntent,
  panel,
  liveRanking,
}: Props) {
  const fr = String(lang).toLowerCase().startsWith('fr');
  const w = words[fr ? 'fr' : 'en'];
  const tr = (a: string, b: string) => (fr ? a : b);
  const title =
    panel === 'ranking'
      ? tr('CLASSEMENT X01', 'X01 RANKING')
      : panel === 'log'
        ? tr('LOG · VOLÉES X01', 'X01 VISIT LOG')
        : w.title;

  const [rankScope, setRankScope] = React.useState<'leg' | 'match'>('leg');
  const [logFilter, setLogFilter] = React.useState<'all' | 'bust' | 'finish' | 'power'>('all');
  const [logPlayer, setLogPlayer] = React.useState('');
  const [logLeg, setLogLeg] = React.useState('');
  const [reverse, setReverse] = React.useState(true);
  const [height, setHeight] = React.useState(() => typeof window==='undefined'?720:window.innerHeight);
  const [reportExpanded,setReportExpanded]=React.useState(false);
  React.useEffect(()=>{const update=()=>setHeight(window.visualViewport?.height||window.innerHeight);window.addEventListener('resize',update);window.visualViewport?.addEventListener('resize',update);return()=>{window.removeEventListener('resize',update);window.visualViewport?.removeEventListener('resize',update);};},[]);
  const compact = height < 540;
  const rowSize = height < 440 ? 3 : compact ? 4 : height < 740 ? 6 : 8;
  const [measuredRows,setMeasuredRows]=React.useState<number|null>(null);
  const onCapacity=React.useCallback((available:number,row:number,header:number)=>{
    if(row>0)setMeasuredRows(Math.max(1,Math.floor((available-header-12)/row)));
  },[]);
  const statRowSize=measuredRows??rowSize;
  const [tab, setTab] = React.useState<Tab>('legs');
  const [legTab, setLegTab] = React.useState<'scores' | 'darts'>('scores');
  const [legKey, setLegKey] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<number | null>(null);
  const [scope, setScope] = React.useState<'match' | 'set' | 'leg'>('match');
  const [person, setPerson] = React.useState<string | null>(null);
  const [proPerson, setProPerson] = React.useState<string | null>(null);


  const box = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef(onClose);
  closeRef.current = onClose;

  React.useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('[data-shove-floating-header] button')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
      }
      if (e.key === 'Tab') {
        const a = Array.from(
          box.current?.querySelectorAll<HTMLElement>('button:not([disabled]),select:not([disabled]),input:not([disabled]),summary,[tabindex="0"]') || [],
        ).filter(el => el.getClientRects().length > 0);
        if (!a.length) return;
        if (e.shiftKey && document.activeElement === a[0]) {
          e.preventDefault();
          a[a.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === a[a.length - 1]) {
          e.preventDefault();
          a[0].focus();
        }
      }
    };
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('keydown', key, true);
      previous?.focus();
    };
  }, []);

  const model = React.useMemo(() => buildFloatingStats(config, state, raw, parse), [config, state, raw, raw.length, parse]);
  const { legs, sides } = model;
  const colors = x01PlayerColors(String(state.matchId||''),config.players.map(p=>String(p.id)));
  const sideColor=(id:string)=>id.startsWith('team:') ? liveRanking.find(r=>String(r.id)===id.slice(5))?.color || colors[sides.find(s=>s.id===id)?.members[0]||''] || accent : colors[id.replace(/^player:/,'')] || accent;
  const colorStyle=(id:string)=>({'--xfs-side':sideColor(id)} as React.CSSProperties);

  const proMatchReport = React.useMemo(() => panel==='stats' && tab==='match' ? buildX01ProMatchReport(config,state,model,undefined,raw) : undefined,[panel,tab,config,state,model,raw]);
  const leg = legs.find((l) => l.key === legKey) || legs.find((l) => l.current) || legs[legs.length - 1];
  const index = legs.indexOf(leg);
  const all = React.useMemo(() => legs.flatMap((l) => l.visits), [legs]);
  const selected = leg?.visits || [];
  const scoped = scope === 'leg' ? selected : scope === 'set' ? legs.filter(l=>l.set===leg?.set).flatMap(l=>l.visits) : all;
  const names = Object.fromEntries(config.players.map((p) => [p.id, p.name]));
  const playerMap = React.useMemo(() => Object.fromEntries(config.players.map((p) => [p.id, p])), [config.players]);
  const perSide = sides.map((s) => selected.filter((v) => v.sideId === s.id));
  const length = Math.max(0, ...perSide.map((v) => v.length));
  const duel = sides.length === 2;
  const win = selected.find((v) => v.finish);
  const activeDetail = selected.find((v) => v.id === detail);
  const statsPeople = config.players;
  const chosen = statsPeople.find((p) => p.id === person) || statsPeople[0];
  const summaryFor = (v: StatsVisit[]) => summarizeFloatingVisits(v, config.outMode);
  const matchStats = sides.map((s) => summaryFor(all.filter((v) => v.sideId === s.id)));
  const pressure = React.useMemo(()=>buildX01FinishPressure(config,state,model),[config,state,model]);
  const scopedPressure = React.useMemo(()=>scope!=='match'&&leg?buildX01FinishPressure(config,state,model,{set:leg.set,...(scope==='leg'?{leg:leg.leg}:{})}):pressure,[scope,leg,config,state,model,pressure]);
  const finishStats = statsPeople.map((p) => summaryFor(scoped.filter((v) => v.playerId === p.id)));
  const activeStats = summarizeFloatingVisits(scoped.filter((v) => v.playerId === chosen?.id), config.outMode);
  const proPlayer = statsPeople.find(p=>p.id===proPerson)||statsPeople[0];
  const proVisits = scoped.filter(v=>v.playerId===proPlayer?.id);
  const doubleStats = summarizeDoubleAttempts(proVisits, config.outMode);
  const aimedStats = summarizeAimedDoubles(proVisits, config.outMode);

  const activePro = summarizeProPerformance(all.filter(v=>v.playerId===proPlayer?.id),config.outMode);
  const sidePro = sides.map(s=>summarizeProPerformance(all.filter(v=>v.sideId===s.id),config.outMode));
  const holds = sides.map(s=>summarizeHoldBreak(legs,s.id,sides.length,model.incomplete));
  const pct = (v:number|null)=>v===null?'—':`${v.toFixed(1)} %`;
  const proSelector = <select className="xfs-player-select" aria-label={w.player} value={proPlayer?.id||''} onChange={e=>{setProPerson(e.target.value);}}>{statsPeople.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>;
  const showEstimate = (tab === 'legs' ? selected : tab === 'match' ? all : scoped).some(isEstimatedX01Visit);

  const setLeg = (key: string) => {
    setLegKey(key);
    setDetail(null);
  };

  const playerAvatar = (player?: X01PlayerV3 | null) => (player?.id ? avatars?.[player.id]?.avatarDataUrl : null) || player?.avatar || player?.avatarDataUrl || null;
  const sideAvatar = (sideId: string) => {
    const side = sides.find((s) => s.id === sideId);
    if (!side?.members?.length) return playerAvatar(playerMap[sideId.replace(/^player:/,'')]);
    return playerAvatar(playerMap[side.members[0]]) || null;
  };
  const sideAvatarStyle = (sideId: string) => {
    const avatar = sideAvatar(sideId);
    return {...colorStyle(sideId),...(avatar?{'--xfs-avatar':`url("${avatar}")`}:{})} as React.CSSProperties;
  };

  const shortLabel=(label:string)=>({
    [w.average]: 'AVG 3D',[w.opening]:'FIRST 9',[w.points]:tr('PTS','PTS'),[w.darts]:tr('FL.','DARTS'),[w.visits]:tr('VOLÉES','VISITS'),[w.best]:tr('MAX VOL.','BEST VISIT'),[w.bestFinish]:'MAX FIN.',[w.finishes]:'CHECKOUTS',[w.chances]:tr('OPP. FIN.','FIN. OPP.'),[w.rate]:'FIN. %',
    [tr('Manches gagnées (set actuel)','Legs won (current set)')]:'LEGS / SET',
    [tr('Manches gagnées (match, replay)','Legs won (match, replay)')]:'LEGS / MATCH',
    [tr('Sets gagnés','Sets won')]:'SETS',
    [tr('Fl. / manche gagnée','Darts / won leg')]:tr('FL. / LEG','DARTS / LEG'),
    [tr('Manche gagnée la plus courte (fl.)','Fewest darts in won leg')]:tr('MIN FL.','MIN DARTS'),
    [tr('Moy. phase scoring','Scoring-phase average')]:'AVG SCOR.',
    [tr('Moy. phase finition','Checkout-phase average')]:'AVG FIN.',
    [tr('Écart-type des volées (3 fl.)','3-dart visit standard deviation')]:'SD 3D',
    [tr('Holds (avec le lancer)','Holds (throw first)')]:'HOLDS',
    [tr('Breaks (contre le lancer)','Breaks (throw second)')]:'BREAKS',
    [tr('Taux de hold','Hold rate')]:'HOLD %',
    [tr('Taux de break','Break rate')]:'BREAK %',
    [tr('Finish moyen','Average checkout')]:'AVG FIN.',
  } as Record<string,string>)[label]||label;
  const rowStats = (data: Summary[], rows: StatRow[], headers: string[], ids:string[]=[]) => (
    <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label={w.title}>
      <table className="xfs-table">
        <thead>
          <tr>
            <th></th>
            {headers.map((h, i) => (
              <th key={i} style={colorStyle(ids[i]||"")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th title={r.label}>{shortLabel(r.label)}</th>
              {data.map((s, i) => (
                <td key={i} style={colorStyle(ids[i]||"")}>{r.get(s, i)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const duelStats = (data: Summary[], rows: StatRow[], labels: string[], sideIds?: string[]) => {
    const tonesForRow = (row: StatRow) => {
      if (data.length !== 2) return [false, false] as const;
      const vals = data.map((summary, i) => parseStatNumber(row.get(summary, i)));
      if (!vals.every((n) => Number.isFinite(n))) return [false, false] as const;
      if (row.comparison === 'none') return [false, false] as const;
      const lowBetter = row.comparison ? row.comparison === 'low' : isLowBetterRow(row.label);
      const best = lowBetter ? Math.min(vals[0], vals[1]) : Math.max(vals[0], vals[1]);
      if (vals[0] === vals[1]) return [false, false] as const;
      return [vals[0] === best, vals[1] === best] as const;
    };

    return (
      <section className="xfs-duel-sheet xfs-end-style-sheet" role="table" aria-label={w.match}>
        <div className="xfs-end-duel-head" role="row">
          <div className="xfs-end-player-head left" role="columnheader" style={sideIds?.[0] ? sideAvatarStyle(sideIds[0]) : undefined}>
            <div className="xfs-end-player-avatar" aria-hidden="true" />
            <span>{labels[0]}</span>
          </div>
          <div className="xfs-end-stat-head" role="columnheader">{tr('STAT','STAT')}</div>
          <div className="xfs-end-player-head right" role="columnheader" style={sideIds?.[1] ? sideAvatarStyle(sideIds[1]) : undefined}>
            <div className="xfs-end-player-avatar" aria-hidden="true" />
            <span>{labels[1]}</span>
          </div>
        </div>

        <div className="xfs-end-duel-table" role="rowgroup">
          {rows.map((row) => {
            const [leftBest, rightBest] = tonesForRow(row);
            return (
              <div className="xfs-end-duel-row" role="row" key={row.label}>
                <div className={`xfs-end-duel-value left${leftBest ? ' best' : ''}`} role="cell" style={colorStyle(sideIds?.[0]||"")}>
                  {row.get(data[0], 0)}
                  <span className={`xfs-end-line left${leftBest ? ' best' : ''}`} aria-hidden="true" />
                </div>
                <div className="xfs-end-duel-label" role="rowheader" title={row.label}>{shortLabel(row.label)}</div>
                <div className={`xfs-end-duel-value right${rightBest ? ' best' : ''}`} role="cell" style={colorStyle(sideIds?.[1]||"")}>
                  {row.get(data[1], 1)}
                  <span className={`xfs-end-line right${rightBest ? ' best' : ''}`} aria-hidden="true" />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };


  const matrixPages=(data:Summary[],rows:StatRow[],labels:string[],ids:string[])=>{
    if(data.length===2)return chunks(rows,statRowSize).map(group=>duelStats(data,group,labels,ids));
    return chunks(rows,statRowSize).flatMap(group=>chunks(data.map((_,i)=>i),3).map(indices=>
      rowStats(indices.map(i=>data[i]!),group.map(r=>({...r,get:(v,i)=>r.get(v,indices[i]!)})),indices.map(i=>labels[i]!),indices.map(i=>ids[i]!))));
  };
  const pressurePages=(projection:typeof pressure)=>{
    const rows:StatRow[]=[];
    const read=(i:number)=>projection.rows[i];
    const value=(c:FinishCounts|undefined,field:'attempts'|'successes'|'rate'|'unknown'|'unobservedVisits')=>!projection.complete||!c?'—':field==='rate'?(c.rate==null?'—':`${c.rate.toFixed(1)} %`):String(c[field])+(field==='attempts'&&(c.unknown||c.unobservedVisits)?'+':'');
    for(const [key,frLabel,enLabel] of [['leg','Leg','Leg'],['set','Set','Set'],['match','Match','Match']] as const){
      rows.push({label:tr(`Fl. ${frLabel} tentées`,`${enLabel} darts attempted`),comparison:'none',get:(_,i)=>value(read(i)?.level[key],'attempts')},
        {label:tr(`Fl. ${frLabel} réussies`,`${enLabel} darts hit`),get:(_,i)=>value(read(i)?.level[key],'successes')},
        {label:tr(`Réussite ${frLabel} %`,`${enLabel} darts %`),get:(_,i)=>value(read(i)?.level[key],'rate')},
        {label:tr(`Fl. ${frLabel} inconnues`,`${enLabel} darts unknown`),comparison:'none',get:(_,i)=>value(read(i)?.level[key],'unknown')});
    }
    rows.push({label:tr('Volées non observées','Unobserved visits'),comparison:'none',get:(_,i)=>value(read(i)?.level.leg,'unobservedVisits')},
      {label:tr('Pression · tentées','Pressure · attempts'),comparison:'none',get:(_,i)=>value(read(i)?.pressure,'attempts')},
      {label:tr('Pression · réussies','Pressure · hits'),get:(_,i)=>value(read(i)?.pressure,'successes')},
      {label:tr('Pression · réussite %','Pressure · accuracy %'),get:(_,i)=>value(read(i)?.pressure,'rate')},
      {label:tr('Pression · inconnues','Pressure · unknown'),comparison:'none',get:(_,i)=>value(read(i)?.pressure,'unknown')},
      {label:tr('Adversaire sur finish %','Opponent on checkout %'),get:(_,i)=>value(read(i)?.againstCheckout,'rate')},
      {label:tr('1re fl. de volée %','First dart accuracy %'),get:(_,i)=>value(read(i)?.firstDart,'rate')},
      ...([1,2,3] as const).map(n=>({label:tr(`Finish en ${n} fl.`,`Checkout in ${n} darts`),get:(_:Summary,i:number)=>projection.complete?String(read(i)?.finishLengths[n-1]??0):'—'})),
      {label:tr('BUST avec finish possible','Bust on checkout'),comparison:'low',get:(_,i)=>projection.complete?String(read(i)?.checkoutBusts??0):'—'},
      {label:tr('Max finish sous pression','Best pressure checkout'),get:(_,i)=>projection.complete?fmt(read(i)?.maxPressureCheckout??null):'—'});
    // Existing paginated comparative tables: teams and individual participants.
    const data=projection.rows.map(()=>summaryFor([]));
    return [...matrixPages(data,rows,projection.rows.map(r=>r.name),projection.rows.map(r=>r.id)),<p className="xfs-note">{tr('Fléchettes de leg, set et match imbriquées. + = minimum confirmé ; % indisponible si intention inconnue ou score total. Pression : adversaire pouvant finir en une fléchette.','Leg, set and match darts overlap. + = confirmed minimum; % unavailable with unknown intent or total score. Pressure: opponent can finish in one dart.')}</p>];
  };
  const pager=(pages:React.ReactNode[],key:string,labels?:string[]) => <X01PagedContent key={key} pages={pages} labels={labels} fr={fr} adaptive={panel==='stats'} onCapacity={onCapacity}/>;
  const glossary=(rows:StatRow[])=>chunks(rows.filter(r=>shortLabel(r.label)!==r.label),rowSize).map(group=><section className="xfs-pro-section xfs-glossary"><h3>{tr('LÉGENDE','LEGEND')}</h3>{group.map(r=><div key={r.label}><b>{shortLabel(r.label)}</b><span>{r.label}</span></div>)}</section>);
  const scopeBar = (
    <div className="xfs-scope">
      <span>{w.scope}</span>
      <button type="button" aria-pressed={scope === 'match'} onClick={() => setScope('match')}>
        {w.whole}
      </button>
      <button type="button" aria-pressed={scope === 'set'} onClick={()=>setScope('set')}>{tr('Set','Set')}</button>
      <button type="button" aria-pressed={scope === 'leg'} onClick={() => setScope('leg')}>
        {w.selected}
      </button>
    </div>
  );

  const legNav = (
    <div className="xfs-leg-nav">
      <button type="button" disabled={index <= 0} aria-label={w.prev} onClick={() => setLeg(legs[index - 1].key)}>
        <SymbolIcon tab="prev" />
      </button>
      <label className="xfs-leg-select-shell">
        <span className="xfs-leg-select-label">{w.navigation}</span>
        <select aria-label={w.selectedLeg} value={leg?.key || ''} onChange={(e) => setLeg(e.target.value)}>
          {legs.map((l) => (
            <option value={l.key} key={l.key}>
              {w.set} {l.set} · {w.leg} {l.leg}
              {l.current && state.status === 'playing' ? ` · ${w.current}` : ''}
            </option>
          ))}
        </select>
      </label>
      <button type="button" disabled={index >= legs.length - 1} aria-label={w.next} onClick={() => setLeg(legs[index + 1].key)}>
        <SymbolIcon tab="next" />
      </button>
    </div>
  );

  const matchRows: StatRow[] = [
    { label: w.average, get: (s) => fmt(s.avg, true) + (s.estimated ? '*' : '') },
    {
      label: w.opening,
      get: (_, i) => {
        const f = summarizeOpeningNine(legs, (v) => v.sideId === sides[i].id);
        return fmt(f.avg, true) + (f.estimated ? '*' : '');
      },
    },
    { label: w.points, get: (s) => s.points },
    { label: w.darts, comparison: 'none', get: (s) => `${s.darts}${s.estimated ? '*' : ''}` },
    { label: w.visits, comparison: 'none', get: (s) => s.visits },
    { label: w.best, get: (s) => (s.visits ? s.best : '—') },
    { label: w.bestFinish, get: (s) => (s.finishes ? s.bestFinish : '—') },
    { label: w.finishes, get: (s) => s.finishes },
    {
      label: tr('Manches gagnées (set actuel)', 'Legs won (current set)'),
      get: (_, i) => {
        const s = sides[i];
        return (s.id.startsWith('team:') ? state.teamLegsWon : state.legsWon)?.[s.id.slice(s.id.indexOf(':') + 1)] ?? 0;
      },
    },
    {
      label: tr('Manches gagnées (match, replay)', 'Legs won (match, replay)'),
      get: (_, i) => (model.incomplete ? '—' : summarizeLegPerformance(legs, sides[i].id).wins),
    },
    {
      label: tr('Sets gagnés', 'Sets won'),
      get: (_, i) => {
        const s = sides[i];
        return (s.id.startsWith('team:') ? state.teamSetsWon : state.setsWon)?.[s.id.slice(s.id.indexOf(':') + 1)] ?? 0;
      },
    },
    {
      label: tr('Fl. / manche gagnée', 'Darts / won leg'),
      get: (_, i) => {
        const a = summarizeLegPerformance(legs, sides[i].id);
        return fmt(a.avgDarts, true) + (a.estimated ? '*' : '');
      },
    },
    {
      label: tr('Manche gagnée la plus courte (fl.)', 'Fewest darts in won leg'),
      get: (_, i) => {
        const a = summarizeLegPerformance(legs, sides[i].id);
        return fmt(a.bestDarts) + (a.estimated ? '*' : '');
      },
    },
    { label: tr('Moy. phase scoring','Scoring-phase average'), get: (_,i)=>fmt(sidePro[i].scoring.avg,true) },
    { label: tr('Moy. phase finition','Checkout-phase average'), comparison:'none', get: (_,i)=>fmt(sidePro[i].finishing.avg,true) },
    { label: tr('Écart-type des volées (3 fl.)','3-dart visit standard deviation'), comparison:'none', get: (_,i)=>fmt(sidePro[i].deviation,true) },
    ...(duel ? [
      {label:tr('Holds (avec le lancer)','Holds (throw first)'), get:(_:Summary,i:number)=>holds[i]?.holds??'—'},
      {label:tr('Breaks (contre le lancer)','Breaks (throw second)'), get:(_:Summary,i:number)=>holds[i]?.breaks??'—'},
      {label:tr('Taux de hold','Hold rate'),get:(_:Summary,i:number)=>pct(holds[i]?.holdRate??null)},
      {label:tr('Taux de break','Break rate'),get:(_:Summary,i:number)=>pct(holds[i]?.breakRate??null)},
    ] : []),
    { label: '100+', get: (s) => s.buckets.slice(2).reduce((a, b) => a + b, 0) },
    { label: '140+', get: (s) => s.buckets[3] + s.buckets[4] },
    { label: w.bust, get: (s) => s.busts },
    { label: '0–59', get: (s) => s.buckets[0] },
    { label: '60–99', get: (s) => s.buckets[1] },
    { label: '100–139', get: (s) => s.buckets[2] },
    { label: '140–179', get: (s) => s.buckets[3] },
    { label: '180', get: (s) => s.buckets[4] },
  ];

  const dialogStyle = {
    '--xfs-accent': accent,
    '--xfs-s': MSS_HIT.simple,
    '--xfs-d': MSS_HIT.double,
    '--xfs-t': MSS_HIT.triple,
    '--xfs-miss': MSS_HIT.miss,
    '--xfs-bull': MSS_HIT.bull,
    '--xfs-dbull': MSS_HIT.dbull,
  } as React.CSSProperties;

  return createPortal(
    <div className="xfs-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className="xfs-dialog xfs-premium" style={dialogStyle}>
        <div className="xfs-mss-header">
          <ShoveFloatingHeader title={title} accent={accent} onClose={onClose} tickerSrc={tickerX01} tickerAlt="X01" />
          <small>
            {config.startScore} · {String(config.outMode).toUpperCase()} OUT
          </small>
        </div>

        <main className="xfs-body" key={`${panel}-${tab}`}>
          {panel !== 'ranking' && model.incomplete && <p className="xfs-note">{w.incomplete}</p>}
          {model.unsupportedEntry && <p className="xfs-note" role="status">{tr('Double In / Master In : ancienne partie sans contrôle d’entrée certifié. Rapport PRO indisponible.','Double In / Master In: legacy match without certified entry enforcement. PRO report unavailable.')}</p>}

          {panel === 'stats' && tab === 'legs' && <>
            <nav className="xfs-leg-subtabs" aria-label={w.legs}>
              <button type="button" aria-pressed={legTab==='scores'} onClick={()=>{setLegTab('scores');setDetail(null);}}>SCORES</button>
              <button type="button" aria-pressed={legTab==='darts'} onClick={()=>{setLegTab('darts');setDetail(null);}}>DARTS</button>
            </nav>
            {legTab==='darts' ? pager([
            ...chunks(statsPeople, 2).flatMap(group => {
              const won = legs.filter(l => l.visits.some(v=>v.finish) || !!l.timedWinnerSideId);
              const counts = (l: typeof legs[number], id: string) => {
                const winner = l.visits.find(v=>v.finish);
                if (!sides.find(side=>side.id===(winner?.sideId ?? l.timedWinnerSideId))?.members.includes(id)) return null;
                const visits = l.visits.filter(v=>v.playerId===id && (!winner || v.id<=winner.id));
                return {n:visits.reduce((n,v)=>n+v.darts.length,0), estimated:visits.some(isEstimatedX01Visit)||model.incomplete};
              };
              const lists = group.map(p=>won.flatMap(l=>{const c=counts(l,p.id);return c?[{l,c}]:[]}));
              const pages = Math.max(1,...lists.map(l=>Math.ceil(l.length/Math.max(1,rowSize-2))));
              return Array.from({length:pages},(_,page)=><section className="xfs-won-darts"><h3>{tr('FLÉCHETTES PAR LEG GAGNÉ','DARTS PER WON LEG')}</h3><div style={{display:'grid',gridTemplateColumns:`repeat(${group.length},minmax(0,1fr))`,gap:10,alignItems:'start'}}>{group.map((p,i)=><div key={p.id} style={{color:colors[p.id]}}><strong>{p.name}</strong>{lists[i].slice(page*Math.max(1,rowSize-2),(page+1)*Math.max(1,rowSize-2)).map(({l,c})=><div key={l.key} style={{display:'flex',justifyContent:'space-between',padding:'8px 0',borderBottom:'1px solid currentColor'}}><span>S{l.set} / L{l.leg}{l.timedWinnerSideId ? " · ⏱" : ""}</span><b>{c.n}{c.estimated?'*':''}</b></div>)}</div>)}</div>{lists.some(list=>list.some(({c})=>c.estimated))&&<small>{tr('* Estimation ou replay incomplet.','* Estimated or incomplete replay.')}</small>}{!lists.some(list=>list.length)&&<p className="xfs-empty">{tr('Aucun leg remporté.','No legs won.')}</p>}</section>);

            })
          ], 'won-darts') : <>
            {legNav}
            {win && <div className="xfs-winner">{w.first} : {names[win.playerId]} · {win.score}</div>}
            {activeDetail ? pager([<section className="xfs-detail xfs-inline-detail">
              <div className="xfs-detail-top"><strong>{w.detail} · {names[activeDetail.playerId]}</strong><button type="button" onClick={()=>setDetail(null)} aria-label={w.close}><SymbolIcon tab="close"/></button></div>
              <div className="xfs-detail-scores"><span>{w.before} <b>{activeDetail.before}</b></span><span>{w.after} <b>{activeDetail.after}</b></span></div>
              <div className="xfs-hits">{activeDetail.scoreOnly?w.scoreOnly:activeDetail.darts.map((d,i)=>activeDetail.syntheticDartIndices?.includes(i)?<span key={i}>{tr('MISS auto','Auto MISS')}</span>:<Hit key={i} dart={d}/>)}</div>
            </section>], 'detail') : pager(chunks(sides.map((_,i)=>i),duel?2:3).flatMap(indices=>chunks(Array.from({length},(_,i)=>i),rowSize).map(rounds=><>
              <X01RoundTable compactLive sides={indices.map(i=>{const s=sides[i]!,a=summaryFor(perSide[i]||[]);return {...s,color:sideColor(s.id),avatar:sideAvatar(s.id),remaining:leg?.remaining[s.id],average:fmt(a.avg,true)+(a.estimated?'*':'')};})}
                perSide={indices.map(i=>(perSide[i]||[]).slice(rounds[0]||0,(rounds[0]||0)+rowSize).map(v=>({...v,after:v.after,playerName:names[v.playerId]})))} offset={rounds[0]||0}
                labels={w} detail={detail} onSelect={setDetail}/>
              {!length&&<p className="xfs-empty">{w.empty}</p>}
            </>)), `legs-${leg?.key}`)}
            </>}
          </>}

          {panel==='stats'&&tab==='match'&&<>
            <div className={reportExpanded?'xfs-report-expanded':'xfs-report-actions'}>
              <X01ProReportPanel snapshot={proMatchReport} reportParticipants={sides.map(s=>({id:s.id.slice(s.id.indexOf(":")+1),name:s.name,color:sideColor(s.id),avatarUrl:sideAvatar(s.id),profileId:s.members.length===1?s.members[0]:undefined}))} accent={accent} lang={lang} live onExpandedChange={setReportExpanded}
                unavailableReason={model.unsupportedEntry?tr('Ancienne partie Double In / Master In sans règle d’entrée certifiée.','Legacy Double In / Master In match without certified entry rules.'):undefined}/>
            </div>
            {!reportExpanded&&pager([
              ...matrixPages(matchStats,matchRows,sides.map(s=>s.name),sides.map(s=>s.id)),
              ...pressurePages(pressure),
              ...(sides.some(s=>s.members.length>1)?matrixPages(statsPeople.map(p=>summaryFor(all.filter(v=>v.playerId===p.id))),[
                {label:w.average,get:s=>fmt(s.avg,true)+(s.estimated?'*':'')},{label:w.points,get:s=>s.points},{label:w.best,get:s=>s.best},{label:w.darts,get:s=>s.darts,comparison:'none'}
              ],statsPeople.map(p=>p.name),statsPeople.map(p=>'player:'+p.id)):[]),
              <section className="xfs-pro-section"><h3>{tr('ÉVOLUTION DE LA MOYENNE','AVERAGE PROGRESSION')}</h3>{proSelector}<div style={colorStyle('player:'+proPlayer?.id)}><ProgressionChart values={activePro.progression} label="AVG 3D"/></div><p className="xfs-note">{tr('Moyenne cumulée après chaque volée.','Cumulative average after every visit.')}</p></section>,
              ...glossary(matchRows),
              <p className="xfs-note">{tr('Scoring / finition : selon la possibilité de sortir au début de la volée. Breaks / holds : deux camps, selon la première volée enregistrée de chaque manche terminée.','Scoring / finishing: checkout availability at visit start. Breaks / holds: two sides, based on the first recorded visit in completed legs.')}</p>
            ],'match')}
          </>}

          {panel==='stats'&&tab==='finish'&&(()=>{
            const finishRows:StatRow[]=[
              {label:w.finishes,get:s=>s.finishes},{label:w.bestFinish,get:s=>s.finishes?s.bestFinish:'—'},
              {label:tr('Finish moyen','Average checkout'),get:s=>fmt(s.avgFinish,true)},{label:'100+ FIN.',get:s=>s.finish100},
              {label:w.chances,get:s=>s.opportunities},{label:w.rate,get:s=>s.opportunities?`${(100*s.finishes/s.opportunities).toFixed(1)} %`:'—'}
            ];
            const finishes=scoped.filter(v=>v.finish);
            const targets=doubleStats.targets.filter(d=>d.attempts||d.unknown);

            const pages=[
              ...matrixPages(finishStats,finishRows,statsPeople.map(p=>p.name),statsPeople.map(p=>'player:'+p.id)),
              ...pressurePages(scopedPressure),
              ...chunks(finishes,Math.min(statRowSize,6)).map(group=><section className="xfs-pro-section"><h3>{tr('SORTIES RÉUSSIES','CHECKOUTS')}</h3>{group.length?group.map(v=><article key={v.id} className="xfs-finish-card" style={colorStyle('player:'+v.playerId)}><strong>{names[v.playerId]}</strong><b>{v.score}</b><div className="xfs-hits">{v.scoreOnly?w.scoreOnly:v.darts.map((d,i)=><Hit dart={d} key={i}/>)}</div></article>):<p className="xfs-empty">{tr('Aucune sortie réussie.','No checkouts yet.')}</p>}</section>),
              ...((config.outMode==='double'||config.outMode==='master')?[
                <section className="xfs-pro-section xfs-finish-premium" style={colorStyle('player:'+proPlayer?.id)}><h3>{tr('DOUBLES DE FINITION','FINISHING DOUBLES')}</h3>{proSelector}
                  <div className="xfs-finish-gauge" style={{'--rate':`${model.incomplete||doubleStats.rate==null?0:doubleStats.rate}%`} as React.CSSProperties}><strong>{model.incomplete?'—':pct(doubleStats.rate)}</strong><small>{tr('Réussite réelle','Actual accuracy')}</small></div>
                  <div className="xfs-pro-kpis"><div><strong>{doubleStats.attempts}</strong><small>{tr('Tentatives','Attempts')}</small></div><div><strong>{doubleStats.successes}</strong><small>{tr('Réussis','Hits')}</small></div><div><strong>{doubleStats.unknown}</strong><small>{tr('À qualifier','Unknown')}</small></div></div>
                  <p className="xfs-note">{tr('Score total','Total score')}: {doubleStats.scoreOnly} · {tr('Fl. auto','Auto darts')}: {doubleStats.syntheticDarts}</p>
                </section>,
                <section className="xfs-pro-section"><h3>{tr('TOUS LES DOUBLES VISÉS','ALL AIMED DOUBLES')}</h3>{proSelector}<table className="xfs-table"><thead><tr><th></th><th>{tr('Réussis / tent.','Hits / att.')}</th><th>%</th></tr></thead><tbody>{[[tr('Tous','All'),aimedStats],[tr('Préparation','Setup'),aimedStats.preparation],[tr('Finish','Finish'),aimedStats.finishing]].map(([label,row]:any)=><tr key={label}><th>{label}</th><td>{row.successes}/{row.attempts}{row.unknown||aimedStats.scoreOnly||aimedStats.syntheticDarts?'+':''}</td><td>{model.incomplete?'—':pct(row.rate)}</td></tr>)}</tbody></table><p className="xfs-note">{tr('Fléchettes non qualifiées','Unqualified darts')}: {aimedStats.unknown}</p></section>,
                ...chunks(aimedStats.targets.filter(t=>t.attempts),statRowSize).filter(g=>g.length).map(group=><section className="xfs-pro-section"><h3>{tr('SECTEURS VISÉS · TOUS','AIMED SECTORS · ALL')}</h3>{proSelector}<table className="xfs-table"><thead><tr><th>Double</th><th>{tr('Tent.','Att.')}</th><th>{tr('Réussis','Hits')}</th><th>%</th></tr></thead><tbody>{group.map(d=><tr key={d.target}><th>{d.target===25?'BULL':`D${d.target}`}</th><td>{d.attempts}</td><td>{d.successes}</td><td>{model.incomplete?'—':pct(d.rate)}</td></tr>)}</tbody></table></section>),
                ...chunks(targets,statRowSize).map(group=><section className="xfs-pro-section"><h3>{tr('DÉTAIL DES DOUBLES','DOUBLE DETAILS')}</h3>{proSelector}<table className="xfs-table"><thead><tr><th>Double</th><th>{tr('Tent.','Att.')}</th><th>{tr('Réussis','Hit')}</th><th>?</th><th>%</th></tr></thead><tbody>{group.map(d=><tr key={d.target}><th>{d.target===25?'BULL':`D${d.target}`}</th><td>{d.attempts}</td><td>{d.successes}</td><td>{d.unknown}</td><td>{model.incomplete||doubleStats.scoreOnly||doubleStats.syntheticDarts?'—':pct(d.rate)}</td></tr>)}</tbody></table>{!group.length&&<p className="xfs-note">—</p>}</section>),
                ...(onDoubleIntent&&!model.incomplete?proVisits.filter(v=>!v.scoreOnly&&v.rawIndices?.length).slice().reverse().flatMap(v=>{
                  const rows=getDraftAimedDoubles(v.darts.map((d,i)=>({...d,x01AimedDouble:v.aimedDouble?.[i],x01DoubleIntent:v.doubleIntent?.[i],autoFilled:v.syntheticDartIndices?.includes(i)})),v.before,config.outMode,config);
                  return rows.length?[<section className="xfs-pro-section" key={v.id}><h3>{tr('CORRIGER LA VOLÉE','EDIT VISIT')} #{v.id}</h3>{proSelector}<X01DoubleAimPicker rows={rows} color={accent} lang={lang} onChange={(i,aim)=>{const index=v.rawIndices?.[i];if(index!=null)onDoubleIntent(index,aim);}}/></section>]:[];
                }):[]),
                <p className="xfs-note">{tr('Une sortie sur double confirme automatiquement la tentative. Le taux reste indisponible avec les lancers non qualifiés, score total, fléchettes ajoutées ou replay incomplet.','A double checkout confirms the attempt automatically. Accuracy is unavailable with unclassified darts, total-score visits, padded darts or incomplete replay.')}</p>
              ]:[]),
              ...glossary(finishRows),<p className="xfs-note">{w.finishNote}</p>
            ];
            return <>{scopeBar}{scope!=='match'&&legNav}{pager(pages,`finish-${scope}-${leg?.key}`)}</>;
          })()}

          {panel==='stats'&&tab==='hits'&&<>
            {scopeBar}{scope!=='match'&&legNav}
            <select className="xfs-player-select" aria-label={w.player} value={chosen?.id||''} onChange={e=>setPerson(e.target.value)}>{statsPeople.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <p className="xfs-note xfs-data-count">{w.known}: {activeStats.knownDarts} / {activeStats.darts}{activeStats.estimated?'*':''}</p>
            {activeStats.knownDarts>0?pager([
              <section className="xfs-pro-section"><h3>{tr('RÉPARTITION DES IMPACTS','HIT DISTRIBUTION')}</h3><div className="xfs-hit-bars">{['MISS','S','D','T','1/2 BULL','BULL'].map((label,i)=>{const ratio=100*(activeStats.hits[i]||0)/activeStats.knownDarts;return <div key={label} style={{'--hit-color':`var(--xfs-${['miss','s','d','t','bull','dbull'][i]})`} as React.CSSProperties}><b>{label}</b><span className="xfs-hit-track"><i style={{width:ratio+'%'}}/></span><strong>{activeStats.hits[i]}</strong><small>{ratio.toFixed(1)}%</small></div>;})}</div></section>,
              <section className="xfs-pro-section"><h3>{tr('CARTE DES IMPACTS','HIT HEATMAP')}</h3><SectorHeatmap segments={activeStats.segments} bull={activeStats.hits[4]} dbull={activeStats.hits[5]}/><p className="xfs-note">{tr('Intensité = fréquence. Les simples intérieurs et extérieurs sont regroupés.','Intensity = frequency. Both single rings are grouped.')}</p></section>,
              ...chunks(activeStats.segments.map((v,i)=>({v,n:i+1})),statRowSize).map(group=><section className="xfs-pro-section"><h3>{tr('DÉTAIL PAR SECTEUR','SECTOR DETAILS')}</h3><table className="xfs-table xfs-segments"><thead><tr><th>#</th><th>S</th><th>D</th><th>T</th></tr></thead><tbody>{group.map(({v,n})=><tr key={n}><th>{n}</th>{v.map((x,j)=><td key={j}>{x||'—'}</td>)}</tr>)}</tbody></table></section>)
            ],`hits-${scope}-${chosen?.id}-${leg?.key}`):<p className="xfs-empty">{w.noHits}</p>}
          </>}

          {panel === 'stats' && showEstimate && <p className="xfs-note">* {w.missing}</p>}

          {panel === 'ranking' && (
            <>
              <div className="xfs-scope xfs-center">
                <button type="button" aria-pressed={rankScope === 'leg'} onClick={() => setRankScope('leg')}>
                  {tr('MANCHE', 'LEG')}
                </button>
                <button type="button" aria-pressed={rankScope === 'match'} onClick={() => setRankScope('match')}>
                  MATCH
                </button>
              </div>
              {pager(chunks(buildFloatingRanking(config,state,liveRanking,rankScope),compact?3:5).map(group=><div className="xfs-rank-cards">{group.map(r=>{
                const side=sides.find(s=>s.id===`${config.gameMode==='teams'?'team':'player'}:${r.id}`);
                const stats=summaryFor((rankScope==='leg'?legs.find(l=>l.current)?.visits||[]:all).filter(v=>v.sideId===side?.id));
                const active=side?.members.includes(state.activePlayer)&&state.status==='playing';
                const avatar=side?sideAvatar(side.id):null;
                return <article key={r.id} className="xfs-rank-card" data-active={active?'1':'0'} style={colorStyle(side?.id||'player:'+r.id)}>
                  <div className="xfs-rank-identity"><b>#{r.rank}</b>{avatar?<img src={avatar} alt=""/>:<span className="xfs-rank-avatar-placeholder">{r.name.slice(0,1)}</span>}<strong>{r.name}{active&&<small>{tr('À JOUER','TO THROW')}</small>}{r.arrival>0&&<small>{tr('Arrivée','Finish')} #{r.arrival}</small>}</strong><div className="xfs-rank-score">{r.score===0?'FINI':r.score}<small>{w.remaining}</small></div></div>
                  <div className="xfs-rank-metrics"><span>SETS <b>{r.sets}</b></span><span>LEGS <b>{r.legs}</b></span><span>AVG 3D <b>{fmt(stats.avg,true)}{stats.estimated?'*':''}</b></span></div>
                </article>;
              })}</div>),`rank-${rankScope}`)}
              {model.incomplete && <p className="xfs-note">{w.incomplete}</p>}
              {all.some(isEstimatedX01Visit) && <p className="xfs-note">* {w.missing}</p>}
            </>
          )}

          {panel === 'log' && (() => {
            const entries = filterFloatingLog(legs, logLeg || null, logPlayer || null, logFilter, reverse);
            return (
              <>
                <div className="xfs-log-filters">
                  <select
                    aria-label={w.leg}
                    value={logLeg}
                    onChange={(e) => {
                      setLogLeg(e.target.value);
                    }}
                  >
                    <option value="">{tr('Toutes les manches', 'All legs')}</option>
                    {legs.map((l) => (
                      <option key={l.key} value={l.key}>
                        {w.set} {l.set} · {w.leg} {l.leg}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={w.player}
                    value={logPlayer}
                    onChange={(e) => {
                      setLogPlayer(e.target.value);
                    }}
                  >
                    <option value="">{tr('Tous les joueurs', 'All players')}</option>
                    {statsPeople.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={tr('Type de volée', 'Visit type')}
                    value={logFilter}
                    onChange={(e) => {
                      setLogFilter(e.target.value as typeof logFilter);
                    }}
                  >
                    <option value="all">{tr('Toutes les volées', 'All visits')}</option>
                    <option value="bust">BUST</option>
                    <option value="finish">FINISH</option>
                    <option value="power">100+</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setReverse(!reverse);
                    }}
                  >
                    {reverse ? tr('Récentes ↓', 'Newest ↓') : tr('Anciennes ↑', 'Oldest ↑')}
                  </button>
                </div>
                <p className="xfs-note">
                  {entries.length} {tr('volées validées · les annulations sont répercutées', 'completed visits · undo changes are reflected')}
                </p>
                {pager(chunks(entries,compact?3:rowSize>6?6:5).map(group=><div className="xfs-log">
                  {group.map((v) => (
                    <article key={v.id} style={colorStyle('player:'+v.playerId)}>
                      <div className="xfs-log-top">
                        <small>
                          #{v.id} · S{v.set} / {tr('M', 'L')}
                          {v.leg}
                        </small>
                        <strong>{names[v.playerId] || v.playerId}</strong>
                        <b className={v.bust ? 'bust' : v.finish ? 'finish' : ''}>
                          {v.bust ? 'BUST' : v.score}
                          {v.finish ? ' ✓' : ''}
                        </b>
                      </div>
                      <div className="xfs-log-bottom">
                        <span>
                          {v.before} → <b>{v.after}</b>
                        </span>
                        <div className="xfs-hits">
                          {v.scoreOnly ? (
                            <span>
                              {w.scoreOnly}
                              {v.enteredScore != null ? ` : ${v.enteredScore}` : ''}
                            </span>
                          ) : (
                            v.darts.map((d, i) => v.syntheticDartIndices?.includes(i) ? <span key={i} className="xfs-note">{tr('MISS auto','Auto MISS')}</span> : <Hit key={i} dart={d} />)
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>),`log-${logLeg}-${logPlayer}-${logFilter}-${reverse}`)}
                {!entries.length && <p className="xfs-empty">{w.empty}</p>}
              </>
            );
          })()}
        </main>

        {panel === 'stats' && (
          <nav className="xfs-tabs" aria-label={w.title}>
            {(['legs', 'match', 'finish', 'hits'] as Tab[]).map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={tab === k}
                onClick={() => {
                  setTab(k);
                  setReportExpanded(false);
                  setDetail(null);
                }}
              >
                {k === 'match' ? (
                  <BottomNavIcon name="stats" size={20} />
                ) : k === 'finish' ? (
                  <BottomNavIcon name="games" size={20} />
                ) : (
                  <SymbolIcon tab={k} />
                )}
                <span>{w[k]}</span>
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>,
    document.body,
  );
}
