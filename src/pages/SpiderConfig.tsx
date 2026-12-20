import { gameStorage } from "../lib/gameSlotStorage";
import React from 'react';
import { createPortal } from 'react-dom';
import BackDot from '../components/BackDot';
import PageHeader from '../components/PageHeader';
import InfoDot from '../components/InfoDot';
import PlayerPagedSelector from '../components/PlayerPagedSelector';
import BotPagedSelector from '../components/BotPagedSelector';
import MssArcadeAwenaTip from '../components/config/MssArcadeAwenaTip';
import { useTheme } from '../contexts/ThemeContext';
import { useLang } from '../contexts/LangContext';
import { loadBotPlayers } from '../lib/bots';
import { X01_PRO_BOTS, x01MostUsedDartSetIdForProfile } from './X01ConfigV3';
import { recordProfileUsageForMode } from '../lib/profileUsage';
import { getDartSetsForProfile } from '../lib/dartSetsStore';
import { normalizeSpiderConfig, spiderTargets, SPIDER_BASE_POINTS, SPIDER_CLEAR_PER_ROUND, SPIDER_MAX_ROUNDS, type SpiderConfig, type SpiderTeam } from '../lib/gameEngines/spiderEngine';
import tickerSpider from '../assets/tickers/ticker_spider.webp';
import '../styles/spider.css';

const SAVE = 'dc_modecfg_spider_v1';
const TEAM_COLORS = ['#d95dfc','#30d1ff','#ffbf6a','#63e4b1'];
const STEPS = ['Participants','Araignées','Règles','Saisie','Récapitulatif'];
const TIPS = [
  'Choisis jusqu’à huit profils ou bots. Chacun a ses huit araignées à éliminer.',
  'Les nombres progressent au fil des huit araignées. HARD commence à 90 points ou plus.',
  'Le BULL est rouge pour 50, le 1/2 BULL vert pour 25.',
  'Une sortie Double Out exige un double sur la dernière fléchette.',
  'Finir tôt rapporte 500 points par tour non utilisé.',
];
function savedConfig(): any { try { return JSON.parse(gameStorage.getItem(SAVE) || '{}') || {}; } catch { return {}; } }
function isBot(p: any) { return Boolean(p?.isBot || p?.bot || p?.type === 'bot' || p?.kind === 'bot' || p?.botLevel); }
function shuffle<T>(value: T[]): T[] { const copy=[...value]; for (let i=copy.length-1;i>0;i--) { const j=Math.floor(Math.random()*(i+1)); [copy[i],copy[j]]=[copy[j],copy[i]]; } return copy; }
const nameOf = (p: any) => String(p?.name || p?.displayName || p?.nickname || 'Joueur');

export default function SpiderConfig(props: any) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const english = lang !== 'fr';
  const tr = (fr: string, en: string) => english ? en : fr;
  const go = props.go || props.setTab;
  const quick = props.params?.launchMode === 'quick';
  const store = props.store;
  const saved = React.useMemo(savedConfig, []);
  const accent = '#d95dfc';
  const humanProfiles = React.useMemo(() => (Array.isArray(store?.profiles) ? store.profiles : []).filter((p:any) => !isBot(p)), [store?.profiles]);
  const [bots, setBots] = React.useState<any[]>([]);
  const [selectedIds, setSelectedIds] = React.useState<string[]>(Array.isArray(saved.selectedIds) ? saved.selectedIds.map(String).slice(0,8) : []);
  const [participantMode, setParticipantMode] = React.useState<'players'|'teams'>(saved.participantMode === 'teams' ? 'teams' : 'players');
  const [teamsCount,setTeamsCount] = React.useState(Math.max(2,Math.min(4,Number(saved.teamsCount)||2)));
  const [assignments,setAssignments] = React.useState<Record<string,number>>(saved.assignments || {});
  const [difficulty,setDifficulty] = React.useState<'normal'|'hard'>(saved.difficulty === 'hard' ? 'hard':'normal');
  const [outRule,setOutRule] = React.useState<'straight'|'double'|'master'>(['straight','double','master'].includes(saved.outRule) ? saved.outRule : 'straight');
  const [bullRule,setBullRule] = React.useState<'split'|'full'>(saved.bullRule === 'full' ? 'full':'split');
  const [method,setMethod] = React.useState<'keypad'|'dartboard'>(saved.scoreInputMethod==='dartboard'?'dartboard':'keypad');
  const [botLevel,setBotLevel] = React.useState<'easy'|'normal'|'hard'>(saved.botLevel==='easy'||saved.botLevel==='hard'?saved.botLevel:'normal');
  const [randomOrder,setRandomOrder] = React.useState(Boolean(saved.randomOrder));
  const [playerDartSets,setPlayerDartSets] = React.useState<Record<string,string|null>>(saved.playerDartSets || {});
  const [step,setStep] = React.useState(0);
  const [complete,setComplete] = React.useState(false);
  const [dialog,setDialog] = React.useState<'teams'|'darts'|'awena'|'selected'|null>(null);
  const initialSelection = React.useRef(false);
  React.useEffect(() => { if (!dialog) return; const close = (e: KeyboardEvent) => { if(e.key==='Escape') setDialog(null); }; window.addEventListener('keydown',close); return () => window.removeEventListener('keydown',close); },[dialog]);
  const [error,setError] = React.useState('');

  React.useEffect(() => {
    const indexed=new Map<string,any>();
    for (const p of [...(X01_PRO_BOTS || []),...loadBotPlayers()]) if (p?.id) indexed.set(String(p.id),{...p,id:String(p.id),name:nameOf(p),isBot:true});
    setBots([...indexed.values()]);
  },[]);
  React.useEffect(() => {
    if (!initialSelection.current && humanProfiles.length) { initialSelection.current=true; if (!selectedIds.length) setSelectedIds(humanProfiles.slice(0,Math.min(2,humanProfiles.length)).map((p:any)=>String(p.id))); }
  }, [humanProfiles,selectedIds.length]);
  const pool = React.useMemo(() => {
    const merged = new Map<string,any>();
    for (const p of [...humanProfiles,...bots]) if (p?.id) merged.set(String(p.id),p);
    if (!humanProfiles.length) merged.set('spider-guest',{id:'spider-guest',name:'Joueur invité'});
    return merged;
  },[humanProfiles,bots]);
  const selected: Array<{id:string;name:string;[key:string]:any}> = selectedIds.map((id: string)=>pool.get(id)).filter(Boolean);
  const selectedBotCount = selected.filter(isBot).length;
  const toggler = (id: string) => { setError(''); setSelectedIds(prev=> prev.includes(String(id)) ? prev.filter(p=>p!==String(id)) : prev.length>=8 ? prev : [...prev,String(id)]); };
  const teams: SpiderTeam[] = Array.from({length:teamsCount},(_,i)=>({id:`spider-team-${i+1}`,name:`${tr('Équipe','Team')} ${i+1}`,color:TEAM_COLORS[i%TEAM_COLORS.length]!,playerIds:selected.map(p=>String(p.id)).filter((id,idx)=>((assignments[id] ?? (idx%teamsCount))%teamsCount)===i)}));
  const validTeams = participantMode==='players'||(selected.length>=2&&teams.every(t=>t.playerIds.length>0));
  const canStart = (selected.length > 0 || (!humanProfiles.length && participantMode==='players')) && selected.length<=8 && validTeams;

  React.useEffect(() => {
    try { gameStorage.setItem(SAVE,JSON.stringify({selectedIds, participantMode, teamsCount, assignments, difficulty, outRule, bullRule, scoreInputMethod:method, botLevel, randomOrder, playerDartSets})); } catch {}
  },[selectedIds,participantMode,teamsCount,assignments,difficulty,outRule,bullRule,method,botLevel,randomOrder,playerDartSets]);

  const options = (label:string,value:string,setter:(v:any)=>void,list:{value:string;label:string}[],help?:string) => <label className="spider-field"><span>{label}{help && <small title={help} aria-label={help}>ⓘ</small>}</span><select value={value} onChange={e=>setter(e.target.value)}>{list.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;

  const participants = <div className="spider-section spider-player-art">
    <h3>{tr('Joueurs et équipes','Players & teams')}</h3>
    <div className="spider-switch"><button className={participantMode==='players'?'active':''} onClick={()=>setParticipantMode('players')}>{tr('JOUEURS','PLAYERS')}</button><button className={participantMode==='teams'?'active':''} onClick={()=>setParticipantMode('teams')}>{tr('ÉQUIPES','TEAMS')}</button></div>
    {humanProfiles.length > 0 ? <PlayerPagedSelector profiles={humanProfiles} selectedIds={selectedIds} onToggle={toggler} maxSelection={8} pageSize={8} accent={accent} modalTitle={tr('Choisir les joueurs','Choose players')} showSelectedSummary={false}/>
      : <button className="spider-guest" onClick={()=>toggler('spider-guest')}>{selectedIds.includes('spider-guest') ? '☑':'☐'} {tr('Joueur invité','Guest player')}</button>}
    <div className="spider-bot-picker"><span>{tr('BOTS IA','AI BOTS')} · {selectedBotCount} {tr('sélectionné(s)','selected')}</span><BotPagedSelector bots={bots} selectedIds={selectedIds} onToggle={toggler} maxSelection={8} pageSize={6} accent={accent} showSelectedSummary={false}/></div>
    {selectedBotCount>0 && options(tr('Niveau des bots','Bot skill'),botLevel,setBotLevel,[{value:'easy',label:tr('Facile','Easy')},{value:'normal',label:tr('Normal','Normal')},{value:'hard',label:tr('Difficile','Hard')}])}
    <div className="spider-config-tools">
      <button onClick={()=>setDialog('selected')}><b>☷</b>{tr('Sélection','Selected')} · {selected.length}/8</button>
      {participantMode==='teams' && <button onClick={()=>setDialog('teams')}><b>♟</b>{tr('Équipes','Teams')} · {teamsCount}</button>}
      <button onClick={()=>setDialog('darts')} disabled={!selected.some(p=>!isBot(p))}><b>➶</b>Dartsets</button>
    </div>
    <div className="spider-config-selection-preview">{selected.slice(0,4).map(p=> <span key={p.id}>{nameOf(p)}</span>)}{selected.length>4&&<span>+{selected.length-4}</span>}</div>

  </div>;
  const teamDetails = <div className="spider-section">    {participantMode==='teams' && <><label className="spider-field"><span>{tr('Nombre d’équipes','Teams')}</span><select value={teamsCount} onChange={e=>setTeamsCount(Number(e.target.value))}>{[2,3,4].map(n=><option key={n}>{n}</option>)}</select></label><div className="spider-assignments">{selected.map((p:any,i)=><div key={p.id}><b>{nameOf(p)}</b><select value={(assignments[p.id]??(i%teamsCount))%teamsCount} onChange={e=>setAssignments((a:Record<string,number>)=>({...a,[p.id]:Number(e.target.value)}))}>{teams.map((t,idx)=><option value={idx} key={t.id}>{t.name}</option>)}</select></div>)}</div></>}</div>;
  const dartDetails = <div className="spider-section">    {selected.length>0 && <div className="spider-dartsets">{selected.filter(p=>!isBot(p)).map((p:any)=> <label key={p.id}>{nameOf(p)} <select value={playerDartSets[p.id]??p.dartSetId??''} onChange={e=>setPlayerDartSets((a:Record<string,string|null>)=>({...a,[p.id]:e.target.value||null}))}><option value="">{tr('Dartset du profil / favori','Profile / favorite darts')}</option>{(() => { const matches=getDartSetsForProfile(String(p.id)); return matches.map((d:any)=><option key={d.id} value={d.id}>{d.name||'Dartset'}{d.isFavorite?' ★':''}</option>); })()}</select></label>)}</div>}</div>;
  const spiders = <div className="spider-section"><h3>{tr('Parcours des araignées','Spider course')}</h3>
    {options(tr('Difficulté','Difficulty'),difficulty,setDifficulty,[{value:'normal',label:tr('NORMAL · progressif','NORMAL · progressive')},{value:'hard',label:'HARD · 90+'}],tr('HARD démarre à plus de 90 points','Hard starts above 90'))}
    <div className="spider-mini-grid">{spiderTargets(difficulty).map((n,i)=><div key={i}><span>🕷 {i+1}</span><b>{n}</b></div>)}</div>
    <p>{tr('Huit valeurs progressives définies pour MSS. Les nombres exacts des machines GRAN DARTS ne sont pas publiés.','Eight progressive MSS-defined values. The exact GRAN DARTS machine values are not public.')}</p>
  </div>;
  const rules = <div className="spider-section"><h3>{tr('Règles de finition','Checkout rules')}</h3>
    {options(tr('Sortie','Finish'),outRule,setOutRule,[{value:'straight',label:tr('LIBRE · Straight Out','STRAIGHT OUT')},{value:'double',label:'DOUBLE OUT'},{value:'master',label:'MASTER OUT (D/T)'}],tr('Ramène exactement à zéro. Un dépassement annule la volée.','Reach exactly zero. Going past zero busts the visit.'))}
    {options('BULL',bullRule,setBullRule,[{value:'split',label:tr('1/2 BULL = 25 · BULL = 50','Outer = 25 · Inner = 50')},{value:'full',label:tr('Double BULL · 50 / 50','Full Bull · 50 / 50')}])}
    <label className="spider-field"><span>{tr('Départ','Start order')}</span><select value={randomOrder?'random':'manual'} onChange={e=>setRandomOrder(e.target.value==='random')}><option value="manual">{tr('ALTERNÉ / ordre choisi','SELECTED ORDER')}</option><option value="random">{tr('ALÉATOIRE','RANDOM')}</option></select></label>
    <div className="spider-rule-notice">{tr('Un BUST annule la progression et les points de la volée. Une volée sans araignée éliminée brise le combo. 15 tours par joueur.','A BUST cancels the visit progress and points. A visit with no spider eliminated resets the combo. 15 turns per player.')}</div>
  </div>;
  const input = <div className="spider-section"><h3>{tr('Saisie des fléchettes','Dart entry')}</h3>
    <div className="spider-choice-grid"><button onClick={()=>setMethod('keypad')} className={method==='keypad'?'active':''}><b>⌨</b>{tr('KEYPAD MSS','MSS KEYPAD')}<small>S / D / T / 25 / 50 / MISS</small></button><button onClick={()=>setMethod('dartboard')} className={method==='dartboard'?'active':''}><b>◎</b>{tr('CIBLE INTERACTIVE','INTERACTIVE BOARD')}<small>{tr('Appui direct sur la cible','Tap directly on the dartboard')}</small></button></div>
    <p>{tr('Chaque fléchette est conservée pour l’historique et les statistiques.', 'Every dart is saved for history and stats.')}</p>
  </div>;
  const summary = <div className="spider-section"><h3>{tr('Récapitulatif','Summary')}</h3><div className="spider-summary-table"><div><span>{tr('Participants','Players')}</span><b>{selected.length||(!humanProfiles.length&&participantMode==='players'?1:0)}</b></div><div><span>{tr('Mode','Mode')}</span><b>{participantMode==='teams'?tr('Équipes','Teams'):tr('Joueurs','Players')}</b></div><div><span>{tr('Araignées','Spiders')}</span><b>8 · {difficulty.toUpperCase()}</b></div><div><span>{tr('Tours','Rounds')}</span><b>{SPIDER_MAX_ROUNDS}</b></div><div><span>{tr('Sortie','Out')}</span><b>{outRule.toUpperCase()}</b></div><div><span>BULL</span><b>{bullRule==='full'?'50/50':'25/50'}</b></div><div><span>{tr('Saisie','Input')}</span><b>{method==='keypad'?'KEYPAD':tr('Cible','BOARD')}</b></div><div><span>{tr('Score de base MSS','MSS base score')}</span><b>{SPIDER_BASE_POINTS} pts</b></div><div><span>CLEAR</span><b>+{SPIDER_CLEAR_PER_ROUND}/{tr('tour restant','unused round')}</b></div></div>{!canStart&&<p className="spider-error">{tr('Sélectionne 1 à 8 joueurs et attribue au moins un membre à chaque équipe.','Select 1–8 players and assign at least one player to every team.')}</p>}</div>;

  const blocks = [participants,spiders,rules,input,summary];
  function start() {
    const ids = selected.length ? selectedIds.filter(id=>pool.has(id)) : !humanProfiles.length ? ['spider-guest'] : [];
    if (!ids.length || ids.length>8 || !validTeams) { setError(tr('Sélection de joueurs ou d’équipes invalide.','Invalid player or team selection.')); return; }
    const arranged = randomOrder ? shuffle(ids) : ids;
    const config: SpiderConfig = normalizeSpiderConfig({ selectedIds:arranged, playersList:arranged.map(id=>{ const p=pool.get(id) || {id,name:'Joueur invité'}; return {...p,id,name:nameOf(p),dartSetId:playerDartSets[id]??p.dartSetId??x01MostUsedDartSetIdForProfile(id,humanProfiles)??null,isBot:isBot(p)}; }), participantMode,launchMode:quick?'quick':'arcade',teamConfigs:participantMode==='teams'?teams:[],difficulty,outRule,bullRule,scoreInputMethod:method,randomOrder,botLevel,playerDartSets });
    try { recordProfileUsageForMode('spider',arranged); } catch {}
    if (typeof go === 'function') go('spider_play',config);
  }
  return <div data-spider-config className="spider-screen">
    <PageHeader tickerSrc={tickerSpider} tickerAlt="SPIDER" tickerFit="contain" tickerHeight={82} left={<BackDot color={accent} glow={`${accent}80`} onClick={()=>go?.('spider_config')}/>} right={<InfoDot title={tr('Règles SPIDER','SPIDER rules')} color={accent} content={<SpiderRules english={english}/>} />}/>
    <div className="spider-config-layout"><aside className="spider-side"><div className="spider-side-title">SPIDER <span>{quick?tr('PARTIE RAPIDE','QUICK PLAY'):tr('CONFIGURATION ARCADE','ARCADE SETUP')}</span></div>
    {!quick && <div className="spider-config-mode"><button onClick={()=>setComplete(false)} className={!complete?'active':''}>{tr('GUIDÉE','GUIDED')}</button><button onClick={()=>setComplete(true)} className={complete?'active':''}>{tr('LIBRE','FREE')}</button></div>}
    <div className="spider-step-list">{STEPS.map((label,i)=><button onClick={()=>setStep(i)} className={step===i?'active':''} key={label} aria-current={step===i?'step':undefined}><b>{i+1}</b><span>{english?['Players','Spiders','Rules','Input','Summary'][i]:label}</span></button>)}</div>
    <div className="spider-sidebar-facts"><span>{selected.length||0} / 8 · {difficulty.toUpperCase()}</span><span>{outRule.toUpperCase()} · {bullRule==='full'?'50/50':'25/50'}</span><span>{method==='keypad'?'KEYPAD':tr('CIBLE','BOARD')}</span></div></aside>
    <main className="spider-config-main"><div className="spider-config-body">{blocks[step]}</div>
    <footer className="spider-config-actions">{error&&<span role="alert" className="spider-error">{error}</span>}
      <button className="spider-config-tip" onClick={()=>setDialog('awena')} aria-label={tr('Conseil Awena','Awena tip')}>ⓘ</button>
      <button onClick={()=>setStep((s:number)=>Math.max(0,s-1))} disabled={step===0}>{tr('PRÉC.','BACK')}</button>
      {(quick||complete)&&step!==4&&<button onClick={()=>setStep(4)}>{tr('RÉSUMÉ','SUMMARY')}</button>}
      {step===4?<button className="primary" disabled={!canStart} onClick={start}>{tr('LANCER','START')}</button>:<button className="primary" onClick={()=>setStep((s:number)=>Math.min(STEPS.length-1,s+1))}>{tr('CONTINUER','CONTINUE')}</button>}
    </footer></main></div>
    {dialog&&createPortal(<div className="spider-config-overlay" onClick={e=>{if(e.target===e.currentTarget)setDialog(null);}}><section className="spider-config-dialog" role="dialog" aria-modal="true" aria-label={dialog}><header><strong>{dialog==='teams'?tr('ÉQUIPES','TEAMS'):dialog==='darts'?'DARTSETS':dialog==='selected'?tr('JOUEURS SÉLECTIONNÉS','SELECTED PLAYERS'):'AWENA'}</strong><button autoFocus onClick={()=>setDialog(null)} aria-label={tr('Fermer','Close')}>×</button></header><div className="spider-config-dialog-body">{dialog==='teams'?teamDetails:dialog==='darts'?dartDetails:dialog==='selected'?<div className="spider-config-selected-list">{selected.map(p=><button key={p.id} onClick={()=>toggler(String(p.id))}>{nameOf(p)} <span>×</span></button>)}</div>:<MssArcadeAwenaTip quick={quick} tips={quick?TIPS:undefined} tip={quick?undefined:TIPS[step]}/>}</div></section></div>,document.body)}

  </div>;
}
export function SpiderRules({english=false}:{english?:boolean}) {
  return <div className="spider-rules-modal"><p>{english?'Each player must reduce the eight spider numbers to exactly zero in up to 15 turns.':'Chaque joueur doit ramener à zéro exactement les nombres des huit araignées, en 15 tours au maximum.'}</p><p>{english?'The next spider activates immediately after a valid finish.':'La prochaine araignée s’active immédiatement après un finish valide, y compris au milieu d’une volée.'}</p><p>{english?'BUST cancels the current visit. Straight Out: any dart. Double Out: double only. Master Out: double or triple.':'BUST : la volée est annulée. Straight Out : toute fléchette. Double Out : double obligatoire. Master Out : double ou triple.'}</p><p>{english?'MSS scoring adaptation: 100 points per spider × consecutive-clear combo (×1, ×2, ×3...), doubled on a double or triple finish. A visit without a kill resets the combo. Clearing all eight adds 500 points per unused round.':'Barème adapté MSS : 100 points par araignée × combo de captures consécutives (×1, ×2, ×3…), doublés en finish double ou triple. Une volée sans capture casse le combo. Bonus de 500 points par tour inutilisé si les huit araignées sont éliminées.'}</p><p>{english?'Official GRAN DARTS source does not publish target values or base points; these values are defined for MSS.':'Les valeurs des araignées et les points de base ne sont pas publiés par GRAN DARTS : cette version utilise les paramètres MSS documentés.'}</p></div>;
}
