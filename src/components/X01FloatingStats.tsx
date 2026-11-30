import React from 'react';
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
  getDoubleCandidates,
  summarizeDoubleAttempts,
  summarizeHoldBreak,
  summarizeProPerformance,
  type LiveRankInput,
  type StatsDart,
  type StatsVisit,
} from '../lib/x01FloatingStats';
import './X01ProVisual.css';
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
    <polyline points={values.map((v,i)=>`${x(i)},${y(v)}`).join(' ')} fill="none" stroke="var(--xfs-accent)" strokeWidth="2" strokeLinejoin="round"/>
    <circle cx={x(values.length-1)} cy={y(values[values.length-1])} r="3" fill="var(--xfs-accent)"/>
    <text x="28" y="130" fill="#aeb3be" fontSize="9">1</text><text x="304" y="130" textAnchor="end" fill="#aeb3be" fontSize="9">{values.length}</text>
  </svg><strong>{values[values.length-1].toFixed(2)}</strong><small>{label}</small></div>;
}

function SectorHeatmap({segments,bull,dbull}:{segments:number[][];bull:number;dbull:number}) {
  const order=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
  const max=Math.max(1,bull,dbull,...segments.flat());
  const point=(r:number,a:number)=>[120+r*Math.cos(a),120+r*Math.sin(a)];
  const arc=(r1:number,r2:number,a:number,b:number)=>{const p=point(r2,a),q=point(r2,b),u=point(r1,b),v=point(r1,a);return `M${p.join(',')} A${r2},${r2} 0 0 1 ${q.join(',')} L${u.join(',')} A${r1},${r1} 0 0 0 ${v.join(',')} Z`;};
  const color=(n:number)=>n?`rgba(246,194,86,${.20+.80*n/max})`:'#20252d';
  return <svg className="xfs-heatmap" viewBox="0 0 240 240" role="img" aria-label="S / D / T · BULL25 / BULL50">
    {order.map((n,i)=>{const a=-Math.PI/2+(i-.5)*Math.PI/10,b=a+Math.PI/10;const label=point(110,(a+b)/2);return <g key={n}>{[[9,54,0],[54,61,2],[61,94,0],[94,101,1]].map(([r1,r2,m],j)=><path key={j} d={arc(r1,r2,a,b)} fill={color(segments[n-1][m])} stroke="#080b10" strokeWidth=".7"><title>{['S','D','T'][m]}{n}: {segments[n-1][m]}</title></path>)}<text x={label[0]} y={label[1]+3} textAnchor="middle" fill="#eef0f4" fontSize="10" fontWeight="700">{n}</text></g>;})}
    <circle cx="120" cy="120" r="9" fill={color(bull)} stroke="#080b10"><title>BULL25: {bull}</title></circle><circle cx="120" cy="120" r="4" fill={color(dbull)} stroke="#080b10"><title>BULL50: {dbull}</title></circle>
  </svg>;
}

type Props = {
  config: X01ConfigV3;
  state: X01MatchStateV3;
  raw: any[];
  parse: (d: any) => StatsDart;
  accent: string;
  lang: string;
  onClose: () => void;
  onDoubleIntent?: (rawIndex: number, intent: boolean | undefined) => void;
  panel: X01InfoPanel;
  liveRanking: LiveRankInput[];
};

export default function X01FloatingStats({
  config,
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
  const [limit, setLimit] = React.useState(40);
  const [tab, setTab] = React.useState<Tab>('legs');
  const [legKey, setLegKey] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<number | null>(null);
  const [scope, setScope] = React.useState<'match' | 'leg'>('match');
  const [person, setPerson] = React.useState<string | null>(null);
  const [proPerson, setProPerson] = React.useState<string | null>(null);
  const [candidateLimit, setCandidateLimit] = React.useState(20);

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

  const model = React.useMemo(() => buildFloatingStats(config, state, raw, parse), [config, state, raw, parse]);
  const { legs, sides } = model;
  const proMatchReport = React.useMemo(() => panel==='stats' && tab==='match' ? buildX01ProMatchReport(config,state,model,undefined,raw) : undefined,[panel,tab,config,state,model,raw]);
  const leg = legs.find((l) => l.key === legKey) || legs.find((l) => l.current) || legs[legs.length - 1];
  const index = legs.indexOf(leg);
  const all = React.useMemo(() => legs.flatMap((l) => l.visits), [legs]);
  const selected = leg?.visits || [];
  const scoped = scope === 'leg' ? selected : all;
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
  const finishStats = statsPeople.map((p) => summaryFor(scoped.filter((v) => v.playerId === p.id)));
  const activeStats = summarizeFloatingVisits(scoped.filter((v) => v.playerId === chosen?.id), config.outMode);
  const proPlayer = statsPeople.find(p=>p.id===proPerson)||statsPeople[0];
  const proVisits = scoped.filter(v=>v.playerId===proPlayer?.id);
  const doubleStats = summarizeDoubleAttempts(proVisits, config.outMode);
  const doubleCandidates = getDoubleCandidates(proVisits, config.outMode);
  const activePro = summarizeProPerformance(all.filter(v=>v.playerId===proPlayer?.id),config.outMode);
  const sidePro = sides.map(s=>summarizeProPerformance(all.filter(v=>v.sideId===s.id),config.outMode));
  const holds = sides.map(s=>summarizeHoldBreak(legs,s.id,sides.length,model.incomplete));
  const pct = (v:number|null)=>v===null?'—':`${v.toFixed(1)} %`;
  const proSelector = <select className="xfs-player-select" aria-label={w.player} value={proPlayer?.id||''} onChange={e=>{setProPerson(e.target.value);setCandidateLimit(20);}}>{statsPeople.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>;
  const showEstimate = (tab === 'legs' ? selected : tab === 'match' ? all : scoped).some(isEstimatedX01Visit);

  const setLeg = (key: string) => {
    setLegKey(key);
    setDetail(null);
  };

  const playerAvatar = (player?: X01PlayerV3 | null) => player?.avatar || player?.avatarDataUrl || null;
  const sideAvatar = (sideId: string) => {
    const side = sides.find((s) => s.id === sideId);
    if (!side?.members?.length) return null;
    return playerAvatar(playerMap[side.members[0]]) || null;
  };
  const sideAvatarStyle = (sideId: string) => {
    const avatar = sideAvatar(sideId);
    return avatar ? ({ '--xfs-avatar': `url("${avatar}")` } as React.CSSProperties) : undefined;
  };

  const rowStats = (data: Summary[], rows: StatRow[], headers: string[]) => (
    <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label={w.title}>
      <table className="xfs-table">
        <thead>
          <tr>
            <th></th>
            {headers.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th>{r.label}</th>
              {data.map((s, i) => (
                <td key={i}>{r.get(s, i)}</td>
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
                <div className={`xfs-end-duel-value left${leftBest ? ' best' : ''}`} role="cell">
                  {row.get(data[0], 0)}
                  <span className={`xfs-end-line left${leftBest ? ' best' : ''}`} aria-hidden="true" />
                </div>
                <div className="xfs-end-duel-label" role="rowheader">{row.label}</div>
                <div className={`xfs-end-duel-value right${rightBest ? ' best' : ''}`} role="cell">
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


  const scopeBar = (
    <div className="xfs-scope">
      <span>{w.scope}</span>
      <button type="button" aria-pressed={scope === 'match'} onClick={() => setScope('match')}>
        {w.whole}
      </button>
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
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className="xfs-dialog" style={dialogStyle}>
        <div className="xfs-mss-header">
          <ShoveFloatingHeader title={title} accent={accent} onClose={onClose} tickerSrc={tickerX01} tickerAlt="X01" />
          <small>
            {config.startScore} · {String(config.outMode).toUpperCase()} OUT
          </small>
        </div>

        <main className="xfs-body" key={`${panel}-${tab}`}>
          {panel !== 'ranking' && model.incomplete && <p className="xfs-note">{w.incomplete}</p>}
          {model.unsupportedEntry && <p className="xfs-note" role="status">{tr('Double In / Master In : ancienne partie sans contrôle d’entrée certifié. Rapport PRO indisponible.','Double In / Master In: legacy match without certified entry enforcement. PRO report unavailable.')}</p>}

          {panel === 'stats' && tab === 'legs' && (
            <>
              {legNav}
              {win && (
                <div className="xfs-winner">
                  {w.first} : {names[win.playerId]} · {win.score}
                </div>
              )}
              <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label={w.title}>
                <table className={`xfs-visits ${duel ? 'duel' : ''}`}>
                  <thead>
                    <tr>
                      {!duel && <th className="xfs-num">#</th>}
                      {sides.map((s, i) => {
                        const a = summaryFor(perSide[i]);
                        return (
                          <React.Fragment key={s.id}>
                            {duel && i === 1 && <th className="xfs-num">#</th>}
                            <th>
                              <div className="xfs-side-head" style={sideAvatarStyle(s.id)}>
                                <div className="xfs-side-head-avatar" aria-hidden="true" />
                                <span className="xfs-name">{s.name}</span>
                                <strong className="xfs-score">{leg?.remaining[s.id] ?? '—'}</strong>
                                <small>
                                  <span>{w.remaining}</span>
                                  <span>{w.average}</span>
                                  <b>
                                    {fmt(a.avg, true)}
                                    {a.estimated ? '*' : ''}
                                  </b>
                                </small>
                              </div>
                            </th>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length }, (_, i) => (
                      <tr key={i}>
                        {!duel && <th className="xfs-num">{i + 1}</th>}
                        {perSide.map((vs, j) => {
                          const v = vs[i];
                          return (
                            <React.Fragment key={sides[j].id}>
                              {duel && j === 1 && <th className="xfs-num">{i + 1}</th>}
                              <td>
                                {v ? (
                                  <button
                                    type="button"
                                    className={`xfs-visit ${v.finish ? 'finish' : v.bust ? 'bust' : v.score >= 100 ? 'power' : ''}`}
                                    aria-pressed={detail === v.id}
                                    onClick={() => setDetail(detail === v.id ? null : v.id)}
                                  >
                                    {sides[j].members.length > 1 && <small>{names[v.playerId]}</small>}
                                    <strong>{v.bust ? w.bust : v.score}</strong>
                                    {v.finish && <small>FINISH</small>}
                                  </button>
                                ) : (
                                  '—'
                                )}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!length && <p className="xfs-empty">{w.empty}</p>}
              {activeDetail && (
                <section className="xfs-detail">
                  <div className="xfs-detail-top">
                    <strong>
                      {w.detail} · {names[activeDetail.playerId]}
                    </strong>
                    <button type="button" onClick={() => setDetail(null)} aria-label={w.close}>
                      <SymbolIcon tab="close" />
                    </button>
                  </div>
                  <div className="xfs-detail-scores">
                    <span>
                      {w.before} <b>{activeDetail.before}</b>
                    </span>
                    <span>
                      {w.after} <b>{activeDetail.after}</b>
                    </span>
                  </div>
                  <div className="xfs-hits">
                    {activeDetail.scoreOnly ? (
                      <span>{w.scoreOnly}</span>
                    ) : (
                      activeDetail.darts.map((d, i) => activeDetail.syntheticDartIndices?.includes(i) ? <span key={i} className="xfs-note">{tr('MISS auto','Auto MISS')}</span> : <Hit key={i} dart={d} />)
                    )}
                  </div>
                </section>
              )}
            </>
          )}

          {panel === 'stats' && tab === 'match' && (
            <>
              <section className="xfs-pro-section">
                <h3>{tr('RAPPORT DE MATCH PRO','PRO MATCH REPORT')}</h3>
                <X01ProReportPanel snapshot={proMatchReport} accent={accent} lang={lang} live unavailableReason={model.unsupportedEntry?tr('Ancienne partie Double In / Master In sans règle d’entrée certifiée.','Legacy Double In / Master In match without certified entry rules.'):undefined}/>
              </section>
              {duel
                ? duelStats(matchStats, matchRows, sides.map((s) => s.name), sides.map((s) => s.id))
                : rowStats(matchStats, matchRows, sides.map((s) => s.name))}
              {sides.some((s) => s.members.length > 1) &&
                rowStats(
                  statsPeople.map((p) => summaryFor(all.filter((v) => v.playerId === p.id))),
                  [
                    { label: w.average, get: (s) => fmt(s.avg, true) + (s.estimated ? '*' : '') },
                    { label: w.points, get: (s) => s.points },
                    { label: w.best, get: (s) => s.best },
                    { label: w.darts, comparison: 'none', get: (s) => `${s.darts}${s.estimated ? '*' : ''}` },
                  ],
                  statsPeople.map((p) => p.name),
                )}
              <section className="xfs-pro-section">
                <h3>{tr('ÉVOLUTION DE LA MOYENNE','AVERAGE PROGRESSION')}</h3>
                {proSelector}
                <ProgressionChart values={activePro.progression} label={tr('Moyenne 3D cumulée','Cumulative 3-dart average')} />
                <p className="xfs-note">{tr('Scoring / finition : classement selon la possibilité de sortir au début de la volée. Breaks et holds : deux camps uniquement, selon la première volée enregistrée de chaque manche terminée.','Scoring / finishing: classified by checkout availability at visit start. Breaks and holds: two sides only, based on the first recorded visit in completed legs.')}</p>
              </section>
            </>
          )}

          {panel === 'stats' && tab === 'finish' && (
            <>
              {scopeBar}
              {scope === 'leg' && legNav}
              {rowStats(
                finishStats,
                [
                  { label: w.finishes, get: (s) => s.finishes },
                  { label: w.bestFinish, get: (s) => (s.finishes ? s.bestFinish : '—') },
                  { label: tr('Finish moyen', 'Average checkout'), get: (s) => fmt(s.avgFinish, true) },
                  { label: tr('Checkouts 100+', '100+ checkouts'), get: (s) => s.finish100 },
                  { label: w.chances, get: (s) => s.opportunities },
                  {
                    label: w.rate,
                    get: (s) => (s.opportunities ? `${(100 * s.finishes / s.opportunities).toFixed(1)} %` : '—'),
                  },
                ],
                statsPeople.map((p) => p.name),
              )}
              <p className="xfs-note">{w.finishNote}</p>
              <div className="xfs-finish-list">
                {scoped
                  .filter((v) => v.finish)
                  .map((v) => (
                    <div key={v.id}>
                      <strong>{names[v.playerId]}</strong>
                      <b>{v.score}</b>
                      <span>
                        {v.scoreOnly
                          ? w.scoreOnly
                          : v.darts
                              .map((d) =>
                                !d.segment || !d.multiplier
                                  ? 'MISS'
                                  : d.segment === 25
                                    ? d.multiplier === 2
                                      ? 'BULL50'
                                      : 'BULL25'
                                    : `${['', 'S', 'D', 'T'][d.multiplier]}${d.segment}`,
                              )
                              .join(' · ')}
                      </span>
                    </div>
                  ))}
              </div>
              {(config.outMode==='double'||config.outMode==='master') && <section className="xfs-pro-section">
                <h3>{tr('DOUBLES DE FINITION','FINISHING DOUBLES')}</h3>
                {proSelector}
                <div className="xfs-pro-kpis">
                  <div><strong>{doubleStats.attempts}</strong><small>{tr('Tentatives confirmées','Confirmed attempts')}</small></div>
                  <div><strong>{doubleStats.successes}</strong><small>{tr('Doubles réussis','Successful doubles')}</small></div>
                  <div><strong>{model.incomplete?'—':pct(doubleStats.rate)}</strong><small>{tr('Réussite réelle','Actual accuracy')}</small></div>
                </div>
                <p className="xfs-note">{tr('Une sortie sur double confirme automatiquement la tentative. Les autres lancers sur un reste finissable en double doivent être qualifiés. Le taux reste indisponible tant que des lancers sont non qualifiés, saisis en score total ou que le replay est incomplet.','A double checkout confirms the attempt automatically. Other darts on a double-finishable remainder need confirmation. Accuracy is unavailable with unclassified darts, total-score visits or incomplete replay.')}</p>
                <p className="xfs-note">{tr('À qualifier','Unclassified')}: {doubleStats.unknown} · {tr('Volées score total','Total-score visits')}: {doubleStats.scoreOnly} · {tr('Fléchettes ajoutées','Auto-filled darts')}: {doubleStats.syntheticDarts}</p>
                <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label={w.title}><table className="xfs-table"><thead><tr><th>Double</th><th>{tr('Tent.','Att.')}</th><th>{tr('Réussis','Hit')}</th><th>?</th><th>%</th></tr></thead><tbody>{doubleStats.targets.filter(d=>d.attempts||d.unknown).map(d=><tr key={d.target}><th>{d.target===25?'BULL50':`D${d.target}`}</th><td>{d.attempts}</td><td>{d.successes}</td><td>{d.unknown}</td><td>{model.incomplete||doubleStats.scoreOnly||doubleStats.syntheticDarts?'—':pct(d.rate)}</td></tr>)}</tbody></table></div>
                {onDoubleIntent && doubleCandidates.some(d=>!d.success) && !model.incomplete && <details className="xfs-pro-details"><summary>{tr('Qualifier / corriger les tentatives','Confirm / correct attempts')}</summary>
                  {doubleCandidates.filter(d=>!d.success).slice().reverse().slice(0,candidateLimit).map(d=><div className="xfs-intent-row" key={`${d.visitId}:${d.index}`}><span>#{d.visitId} · {tr('Fl.','Dart')} {d.index+1} · {d.target===25?'BULL50':`D${d.target}`} <Hit dart={d.hit}/></span><div>{([true,false,undefined] as const).map((intent,i)=><button type="button" key={i} aria-pressed={d.intent===intent} disabled={d.rawIndex==null} onClick={()=>d.rawIndex!=null&&onDoubleIntent(d.rawIndex,intent)}>{i===0?tr('Visé','Aimed'):i===1?tr('Non','No'):'?'}</button>)}</div></div>)}
                  {doubleCandidates.filter(d=>!d.success).length>candidateLimit&&<button type="button" className="xfs-more" onClick={()=>setCandidateLimit(n=>n+20)}>{tr('Afficher la suite','Show more')}</button>}
                </details>}
              </section>}
            </>
          )}

          {panel === 'stats' && tab === 'hits' && (
            <>
              {scopeBar}
              {scope === 'leg' && legNav}
              <select className="xfs-player-select" aria-label={w.player} value={chosen?.id || ''} onChange={(e) => setPerson(e.target.value)}>
                {statsPeople.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <p className="xfs-note">
                {w.known}: {activeStats.knownDarts} / {activeStats.darts}
                {activeStats.estimated ? '*' : ''}
              </p>
              {activeStats.knownDarts > 0 ? (
                <>
                  <div className="xfs-hit-grid">
                    {['MISS', 'S', 'D', 'T', 'BULL25', 'BULL50'].map((label, i) => (
                      <div key={label}>
                        <span className={`xfs-hit ${['miss', 's', 'd', 't', 'bull', 'dbull'][i]}`}>{label}</span>
                        <strong>{activeStats.hits[i]}</strong>
                        <small>{(activeStats.hits[i] * 100 / activeStats.knownDarts).toFixed(1)} %</small>
                      </div>
                    ))}
                  </div>
                  <section className="xfs-pro-section"><h3>{tr('CARTE DES IMPACTS','HIT HEATMAP')}</h3><SectorHeatmap segments={activeStats.segments} bull={activeStats.hits[4]} dbull={activeStats.hits[5]}/><p className="xfs-note">{tr('Intensité = fréquence des impacts par secteur et multiplicateur. Les deux zones simples sont regroupées ; aucune position précise n’est déduite.','Intensity = hit frequency by sector and multiplier. Both single rings share one count; no precise position is inferred.')}</p></section>
                  <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label={w.title}>
                    <table className="xfs-table xfs-segments">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>S</th>
                          <th>D</th>
                          <th>T</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeStats.segments.map((a, i) => (
                          <tr key={i}>
                            <th>{i + 1}</th>
                            {a.map((n, j) => (
                              <td key={j}>{n || '—'}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="xfs-empty">{w.noHits}</p>
              )}
            </>
          )}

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
              <p className="xfs-note">
                {rankScope === 'leg'
                  ? tr('Ordre d’arrivée si disponible, puis score restant.', 'Finish order if available, then remaining score.')
                  : tr(
                      'Sets puis manches du set actuel ; ordre d’arrivée en Multi Continuer. Résultat moteur si disponible en fin de match.',
                      'Sets then current-set legs; finish order in Multi Continue. Engine result if available at match end.',
                    )}
              </p>
              <div className="xfs-table-scroll" tabIndex={0} role="region" aria-label={w.title}>
                <table className="xfs-table xfs-rank">
                  <thead>
                    <tr>
                      <th>{tr('Rang / participant', 'Rank / participant')}</th>
                      <th>{w.remaining}</th>
                      <th>{tr('LEGS (set)', 'LEGS (set)')}</th>
                      <th>SETS</th>
                      <th>{w.average}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {buildFloatingRanking(config, state, liveRanking, rankScope).map((r) => {
                      const side = sides.find((s) => s.id === `${config.gameMode === 'teams' ? 'team' : 'player'}:${r.id}`);
                      const stats = summaryFor(
                        (rankScope === 'leg' ? legs.find((l) => l.current)?.visits || [] : all).filter((v) => v.sideId === side?.id),
                      );
                      const active = side?.members.includes(state.activePlayer) && state.status === 'playing';
                      return (
                        <tr key={r.id}>
                          <th>
                            <span className="xfs-rank-id" style={{ color: r.color || accent }}>
                              #{r.rank}
                            </span>{' '}
                            {r.name}
                            {active && <small className="xfs-rank-active">{tr('À JOUER', 'TO THROW')}</small>}
                            {r.arrival > 0 && (
                              <small className="xfs-rank-active">
                                {tr('Arrivée', 'Finish order')} #{r.arrival}
                              </small>
                            )}
                          </th>
                          <td>{r.score === 0 ? 'FINI' : r.score}</td>
                          <td>{r.legs}</td>
                          <td>{r.sets}</td>
                          <td>
                            {fmt(stats.avg, true)}
                            {stats.estimated ? '*' : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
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
                      setLimit(40);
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
                      setLimit(40);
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
                      setLimit(40);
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
                      setLimit(40);
                    }}
                  >
                    {reverse ? tr('Récentes ↓', 'Newest ↓') : tr('Anciennes ↑', 'Oldest ↑')}
                  </button>
                </div>
                <p className="xfs-note">
                  {entries.length} {tr('volées validées · les annulations sont répercutées', 'completed visits · undo changes are reflected')}
                </p>
                <div className="xfs-log">
                  {entries.slice(0, limit).map((v) => (
                    <article key={v.id}>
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
                </div>
                {!entries.length && <p className="xfs-empty">{w.empty}</p>}
                {entries.length > limit && (
                  <button type="button" className="xfs-more" onClick={() => setLimit(limit + 40)}>
                    {tr('Afficher 40 volées de plus', 'Show 40 more visits')}
                  </button>
                )}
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
