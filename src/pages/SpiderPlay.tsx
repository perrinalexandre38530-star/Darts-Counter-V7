import { getGameSlot, setGameSlot, removeGameSlot } from "../lib/gameSlotStorage";
import {spiderChallengePreset} from '../stats/spiderChallenge';
import React from 'react';
import {getStorageUser} from '../lib/storage';
import BackDot from '../components/BackDot';
import PageHeader from '../components/PageHeader';
import Keypad from '../components/Keypad';
import DartboardClickable from '../components/DartboardClickable';
import ProfileAvatar from '../components/ProfileAvatar';
import { useLang } from '../contexts/LangContext';
import {
  createSpiderState, playSpiderVisit, normalizeSpiderConfig, spiderActivePlayer,
  spiderDartScore, spiderDartLabel, spiderOutValid, spiderCheckout, spiderBotVisit, spiderStandings,
  SPIDER_COUNT, SPIDER_MAX_ROUNDS,
  type SpiderConfig, type SpiderDart, type SpiderState,
} from '../lib/gameEngines/spiderEngine';
import tickerSpider from '../assets/tickers/ticker_spider.webp';
import { SpiderRules } from './SpiderConfig';
import '../styles/spider.css';

const SAVE='dc_spider_autosave_v1';
function saveKey(c:SpiderConfig,scope:string){return `${SAVE}:${encodeURIComponent(scope)}:${c.challengeId||'game'}:${encodeURIComponent(matchSignature(c))}`;}
type Overlay='none'|'rules'|'ranking'|'stats'|'history'|'end'|'actions'|'web'|'config';
function matchSignature(config: SpiderConfig) { return JSON.stringify([config.selectedIds,config.difficulty,config.outRule,config.bullRule,config.participantMode,config.teamConfigs,config.selectedIds.map(id=>config.playerDartSets[id]||null),...(config.challengeId?[config.challengeId]:[])]); }
function spiderSlot(c:SpiderConfig){return `spider:${c.challengeId||"game"}:${matchSignature(c)}`;}
function getSave(config: SpiderConfig,scope:string) { try { const saved=JSON.parse(getGameSlot(spiderSlot(config),saveKey(config,scope))||'null'); return saved?.signature===matchSignature(config) && saved?.state?.perPlayer && Array.isArray(saved?.state?.history) && saved.state.players?.length && saved.state.targets?.length===SPIDER_COUNT ? saved : null; } catch { return null; } }
function normalizeDart(v:number,mult:1|2|3):SpiderDart { return {v:v===25?25:Math.max(0,Math.min(20,v)),mult:v===25?(mult===2?2:1):mult}; }
const LANG={fr:{playing:'JOUEUR ACTIF',objective:'OBJECTIF',round:'TOUR',spiders:'ARAIGNÉES',combo:'COMBO',scores:'SCORES',board:'TOILE DES ARAIGNÉES',current:'VOLÉE EN COURS',undo:'ANNULER',next:'PASSER',validate:'VALIDER',stats:'STATS',ranking:'CLASSEMENT',rules:'RÈGLES',actions:'ACTIONS',visits:'VOLÉES',return:'Retour à la configuration',finish:'PARTIE TERMINÉE',replay:'REJOUER',history:'HISTORIQUE',close:'FERMER',winner:'VAINQUEUR',done:'TERMINÉ',bot:'BOT EN JEU',help:'Aide checkout',noDart:'Fléchette en attente'},en:{playing:'ACTIVE PLAYER',objective:'TARGET',round:'ROUND',spiders:'SPIDERS',combo:'COMBO',scores:'SCORES',board:'SPIDER WEB',current:'CURRENT VISIT',undo:'UNDO',next:'PASS',validate:'VALIDATE',stats:'STATS',ranking:'STANDINGS',rules:'RULES',actions:'ACTIONS',visits:'VISITS',return:'Back to setup',finish:'GAME OVER',replay:'PLAY AGAIN',history:'HISTORY',close:'CLOSE',winner:'WINNER',done:'FINISHED',bot:'BOT PLAYING',help:'Checkout tip',noDart:'Waiting for dart'}};

export default function SpiderPlay(props:any) {
  const {lang} = useLang();
  const en = lang!=='fr';
  const t = en?LANG.en:LANG.fr;
  const config = React.useMemo<SpiderConfig>(()=>normalizeSpiderConfig(props.params?.config || props.params || props.config || {}),[]);
  const go = props.go || props.setTab;
  const onFinish = props.onFinish as ((record:any, opts?:{navigate?:boolean;confirmPersistence?:boolean;suppressFailureAlert?:boolean})=>Promise<boolean>)|undefined;
  const profiles = React.useMemo(()=>{
    const pool = new Map<string,any>();
    const fromStore=Array.isArray(props.store?.profiles)?props.store.profiles:[];
    for (const p of [...fromStore,...config.playersList]) if(p?.id)pool.set(String(p.id),{...(pool.get(String(p.id))||{}),...p});
    return config.selectedIds.map((id,i)=>{
      const p=pool.get(id)||{id,name:en?'Guest':'Invité'};
      return {id,name:String(p.name||p.displayName||`Joueur ${i+1}`),...p,isBot:Boolean(p.isBot||p.bot||p.botLevel),dartSetId:config.playerDartSets[id]??p.dartSetId??null};
    });
  },[config,props.store]);
  const initialState = React.useMemo(()=>createSpiderState(profiles,config),[]);
  const [state,setState]=React.useState<SpiderState>(initialState);
  const [undo,setUndo]=React.useState<SpiderState[]>([]);
  const [darts,setDarts]=React.useState<SpiderDart[]>([]);
  const [mult,setMult]=React.useState<1|2|3>(1);
  const [overlay,setOverlay]=React.useState<Overlay>('none');
  const inputRef=React.useRef<HTMLDivElement>(null);
  const [boardSize,setBoardSize]=React.useState(260);
  const [notice,setNotice]=React.useState('');
  const [botThinking,setBotThinking]=React.useState(false);
  const [restore,setRestore]=React.useState<any>(null);
  const [storageReady,setStorageReady]=React.useState(false);
  const matchId=React.useRef(`spider-${Date.now()}-${Math.random().toString(36).slice(2,7)}`);
  const savedMatch=React.useRef('');
  const scope=React.useRef(getStorageUser()||'local').current;
  const draftKey=saveKey(config,scope);
  const [saveStatus,setSaveStatus]=React.useState<'idle'|'saving'|'saved'|'error'>('idle');
  const [saveAttempt,setSaveAttempt]=React.useState(0);
  const active=spiderActivePlayer(state);
  const progress=active?state.perPlayer[active.id]:null;
  const activeIsBot=Boolean(active?.isBot || active?.botLevel);
  React.useLayoutEffect(()=>{
    const el=inputRef.current;if(!el)return;
    const fit=()=>{
      const available=el.clientHeight;
      if(!available)return;
      // Size the actual five keypad rows, rather than zooming the entire control.
      const rowHeight=Math.max(16,Math.min(64,Math.floor((available-30)/5)));
      el.style.setProperty('--spider-key-height',`${rowHeight}px`);
      const actions=el.querySelector<HTMLElement>('.spider-actions');
      const reserved=actions?actions.offsetHeight+6:0;
      setBoardSize(Math.max(32,Math.floor(Math.min(420,el.clientWidth,available-reserved))));
    };
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(fit):null;observer?.observe(el);window.addEventListener('resize',fit);fit();return()=>{observer?.disconnect();window.removeEventListener('resize',fit);};
  },[config.scoreInputMethod,activeIsBot,state.finished,darts.length,storageReady]);
  React.useEffect(()=>{
    if(overlay==='none')return;
    const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();setOverlay('none');}};
    window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);
  },[overlay]);
  const standing=spiderStandings(state);
  const latestVisit=state.history[state.history.length-1];
  const [effect,setEffect]=React.useState<{key:number;kind:string;label:string;detail:string}|null>(null);
  const effectCursor=React.useRef(0);
  React.useEffect(()=>{
    const count=state.history.length;
    if(count<=effectCursor.current || !latestVisit){effectCursor.current=count;setEffect(null);return;}
    effectCursor.current=count;
    const player=state.players.find(p=>p.id===latestVisit.playerId);
    const clearedAll=latestVisit.cleared>0 && latestVisit.endSpider===SPIDER_COUNT;
    const kind=latestVisit.bust?'bust':clearedAll?'clear':latestVisit.combo>1?'combo':latestVisit.cleared?'capture':'';
    if(!kind){setEffect(null);return;}
    setEffect({key:count,kind,label:kind==='bust'?'BUST':kind==='clear'?'CLEAR!':kind==='combo'?`COMBO ×${latestVisit.combo}`:en?'SPIDER DOWN!':'ARAIGNÉE ÉLIMINÉE !',detail:`${player?.name||''} · +${latestVisit.points} PTS`});
    const timer=window.setTimeout(()=>setEffect(null),1800);
    return()=>window.clearTimeout(timer);
  },[state.history.length]);
  const preview=progress?(() => {let remaining=progress.remaining,index=progress.spiderIndex,bust=false;for(const dart of darts){if(bust||index>=SPIDER_COUNT)break;const value=spiderDartScore(dart,config.bullRule);if(value>remaining || (value===remaining&&!spiderOutValid(dart,config.outRule)) || (value>0&&config.outRule==='double'&&remaining-value===1)){bust=true;break;}remaining-=value;if(!remaining){index++;remaining=state.targets[index]||0;}}return {remaining,index,bust};})():null;
  const displayIndex=preview&&!preview.bust?preview.index:progress?.spiderIndex||0;
  const displayRemaining=preview&&!preview.bust?preview.remaining:progress?.remaining||0;
  const guidance=preview && !preview.bust && preview.index<SPIDER_COUNT && !progress?.finished ? spiderCheckout(preview.remaining,config.outRule,config.bullRule,3-darts.length) : null;
  const leaders=standing.filter(s=>s.score===standing[0]?.score&&s.cleared===standing[0]?.cleared&&s.rounds===standing[0]?.rounds);
  const winnerLabel=leaders.length>1?(en?'Tie: ':'Égalité : ')+leaders.map(s=>s.name).join(' / '):leaders[0]?.name||'—';

  React.useEffect(()=>{const found=getSave(config,scope);if(found)setRestore(found);else setStorageReady(true);},[]);
  React.useEffect(()=>{if(!storageReady||(getStorageUser()||'local')!==scope)return;try {if(state.finished&&savedMatch.current===matchId.current)removeGameSlot(spiderSlot(config),draftKey);else if(state.history.length||darts.length)setGameSlot(spiderSlot(config),JSON.stringify({signature:matchSignature(config),matchId:matchId.current,state,undo:undo.slice(-25),darts}),draftKey);else removeGameSlot(spiderSlot(config),draftKey);}catch{}},[state,undo,darts,storageReady,config]);
  function restoreChoice(resume:boolean){if(resume&&restore){effectCursor.current=restore.state.history.length;setState(restore.state);setUndo(restore.undo||[]);setDarts(restore.darts||[]);setMult(1);matchId.current=restore.matchId||matchId.current;setNotice(en?'Game restored':'Partie restaurée');}else {try{removeGameSlot(spiderSlot(config),draftKey);}catch{}}setRestore(null);setStorageReady(true);}
  function commit(dartList:SpiderDart[]) {
    if(!storageReady||restore||state.finished||!dartList.length||dartList.length>3)return;
    setUndo(history=>[...history.slice(-24),state]);
    setState(previous=>playSpiderVisit(previous,dartList));
    setDarts([]);setMult(1);setNotice('');
  }
  function add(v:number,multiplier?:1|2|3) {
    if(!storageReady||restore||state.finished||activeIsBot||botThinking||darts.length>=3)return;
    const d=normalizeDart(v,multiplier||mult);
    setDarts(previous=>previous.length<3?[...previous,d]:previous);setMult(1);
  }
  function cancel(){if(activeIsBot||botThinking||state.finished)return;if(darts.length){setDarts(list=>list.slice(0,-1));setMult(1);return;}if(undo.length){setState(undo[undo.length-1]);setUndo(list=>list.slice(0,-1));setNotice(en?'Last visit restored':'Volée restaurée');setOverlay('none');}}
  function back(){if(state.finished&&saveStatus!=='saved'&&!window.confirm(en?'Result not confirmed. Leave and recover it from the same setup later?':'Résultat non confirmé. Quitter et le reprendre depuis la même configuration ?'))return;if((state.history.length||darts.length)&&!state.finished&&!window.confirm(en?'Leave Spider? Progress is saved for resuming.':'Quitter SPIDER ? Tu pourras reprendre cette partie.'))return;go?.('spider_config',config.challengeId?{spiderChallenge:true,challengeId:config.challengeId,challengeReturn:config.challengeReturn,participantId:config.selectedIds[0]}:config);}
  function restart(){if(state.finished&&saveStatus!=='saved')return;setSaveStatus('idle');const next=createSpiderState(profiles,config);matchId.current=`spider-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;savedMatch.current='';try{removeGameSlot(spiderSlot(config),draftKey);}catch{}effectCursor.current=0;setEffect(null);setState(next);setUndo([]);setDarts([]);setMult(1);setOverlay('none');setNotice('');}
  React.useEffect(()=>{
    if(!storageReady||restore||state.finished||!activeIsBot||!active){setBotThinking(false);return;}
    setBotThinking(true);
    const timer=window.setTimeout(()=>{
      const botDarts=spiderBotVisit(state,active.botLevel||config.botLevel);
      setUndo(list=>[...list.slice(-24),state]);
      setState(previous=>playSpiderVisit(previous,botDarts));
      setDarts([]);setMult(1);setBotThinking(false);
    },600);
    return()=>window.clearTimeout(timer);
  },[storageReady,restore,state.history.length,state.activePlayerIndex,state.finished,active?.id]);

  function buildHistoryRecord(){
    const now=state.finishedAt||Date.now();
    const first=standing[0];
    const tied=Boolean(standing[1]&&first.score===standing[1].score&&first.cleared===standing[1].cleared&&first.rounds===standing[1].rounds);
    const winnerId=tied?null:first?.id||null;
    const winnerIds=tied?standing.filter(s=>s.score===first.score&&s.cleared===first.cleared&&s.rounds===first.rounds).map(s=>s.id):first?[first.id]:[];
    const rows=state.players.map(p=>{const s=state.perPlayer[p.id];const team=config.teamConfigs.find(t=>t.playerIds.includes(p.id));const ownerId=config.participantMode==='teams'?team?.id:p.id;const win=Boolean(ownerId&&winnerIds.includes(ownerId));
      const dartsForPlayer=state.history.filter(v=>v.playerId===p.id);const success=dartsForPlayer.filter(v=>v.cleared>0&&!v.bust).length;
      return {id:p.id,playerId:p.id,profileId:p.id,name:p.name,avatarDataUrl:p.avatarDataUrl||p.avatarUrl||p.avatar||null,dartSetId:p.dartSetId||config.playerDartSets[p.id]||null,teamId:team?.id||null,team:team?.id||null,win,winner:win,isBot:Boolean(p.isBot),score:s.score,points:s.score,finalScore:s.score,darts:s.darts,dartsThrown:s.darts,visits:s.visits,rounds:s.rounds,spidersCleared:s.cleared,targetsCleared:s.cleared,clearBonus:s.clearBonus,combo:s.combo,bestCombo:s.bestCombo,busts:s.busts,misses:s.misses,singles:s.singles,doubles:s.doubles,triples:s.triples,bulls:s.bulls,dbulls:s.dbulls,dartPoints:s.dartPoints,avg3DScore:s.darts?Math.round(s.dartPoints/s.darts*300)/100:0,successVisits:success,failedVisits:s.visits-success,perfectVisits:s.perfectRounds,successRate:s.visits?Math.round(success/s.visits*100):0,rawStats:s};
    });
    const teams=config.teamConfigs.map(t=>({...t,players:t.playerIds,score:rows.filter(r=>t.playerIds.includes(r.id)).reduce((acc,r)=>acc+r.score,0),winner:winnerIds.includes(t.id)}));
    const stats={totalDarts:rows.reduce((s,p)=>s+p.darts,0),totalVisits:rows.reduce((s,p)=>s+p.visits,0),spidersCleared:rows.reduce((s,p)=>s+p.spidersCleared,0),totalBUST:rows.reduce((s,p)=>s+p.busts,0),clearBonuses:rows.reduce((s,p)=>s+p.clearBonus,0),durationMs:now-state.startedAt};
    const summary={spiderChallengeId:config.challengeId,spiderChallengeParticipant:config.participantMode,spiderConfig:{difficulty:config.difficulty,outRule:config.outRule,bullRule:config.bullRule,participantMode:config.participantMode},kind:'spider',sport:'darts',mode:'spider',winnerId,winnerIds,winnerName:tied?(en?'Tie':'Égalité'):first?.name||'—',tied,standings:standing,rankings:standing,players:rows,perPlayer:rows,teams,matchStats:stats,durationMs:stats.durationMs,scoreLine:standing.map(s=>`${s.name} ${s.score}`).join(' • '),game:{mode:'spider',teams}};
    return {id:matchId.current,matchId:matchId.current,kind:'spider',sport:'darts',mode:'spider',status:'finished',createdAt:state.startedAt,updatedAt:now,winnerId,winnerIds,players:rows,teams,summary,game:{mode:'spider',teams},payload:{kind:'spider',sport:'darts',mode:'spider',winnerId,winnerIds,tied,config,players:rows,teams,summary,visits:state.history,visitHistory:state.history,stats:{sport:'darts',mode:'spider',players:rows,teams,match:stats,global:stats},state:{perPlayer:state.perPlayer,targets:state.targets,finished:state.finished}}};
  }
  React.useEffect(()=>{
    if(!state.finished||!storageReady)return;
    setOverlay('end');
    if(savedMatch.current===matchId.current)return;
    if(!onFinish||(getStorageUser()||'local')!==scope){setSaveStatus('error');return;}
    const id=matchId.current;
    setSaveStatus('saving');
    let alive=true;
    Promise.resolve().then(()=>onFinish(buildHistoryRecord(),{navigate:false,confirmPersistence:true,suppressFailureAlert:true})).then(ok=>{
      if(!ok)throw new Error('History commit failed');
      try{const pending=JSON.parse(getGameSlot(spiderSlot(config),draftKey)||'null');if(pending?.matchId===id)removeGameSlot(spiderSlot(config),draftKey);}catch{}
      if(alive&&matchId.current===id){savedMatch.current=id;setSaveStatus('saved');}
    }).catch(error=>{console.error('SPIDER history',error);if(alive)setSaveStatus('error');});
    return()=>{alive=false;};
  },[state.finished,storageReady,saveAttempt]);

  const allDartsForPlayer=active?state.history.filter(v=>v.playerId===active.id):[];
  const avatarSrc=active?.avatarDataUrl||active?.avatarUrl||active?.avatar||'';
  const checkedDarts=darts.map(d=>spiderDartLabel(d));
  const dartboardHelp=guidance?.[0];


  function overlayTable(){return <table><thead><tr><th>#</th><th>{en?'Player / team':'Joueur / équipe'}</th><th>{en?'Spiders':'Araignées'}</th><th>Score</th></tr></thead><tbody>{standing.map((s,i)=><tr key={s.id}><td>{i+1}</td><td>{s.name}</td><td>{s.cleared}/{config.participantMode==='teams'?SPIDER_COUNT*s.playerIds.length:SPIDER_COUNT}</td><td><strong style={{color:'#e4a8ff'}}>{s.score}</strong></td></tr>)}</tbody></table>}
  function overlayStats(){return <table><thead><tr><th>{en?'Player':'Joueur'}</th><th>{en?'Darts':'Flèches'}</th><th>{en?'Rounds':'Tours'}</th><th>BUST</th><th>COMBO</th><th>{en?'Spiders':'Araignées'}</th><th>{en?'Success':'Réussite'}</th><th>CLEAR</th></tr></thead><tbody>{state.players.map(p=>{const s=state.perPlayer[p.id];return <tr key={p.id}><td>{p.name}</td><td>{s.darts}</td><td>{s.rounds}</td><td>{s.busts}</td><td>×{s.bestCombo}</td><td>{s.cleared}/8</td><td>{s.visits?Math.round(state.history.filter(v=>v.playerId===p.id&&v.cleared>0&&!v.bust).length/s.visits*100):0}%</td><td>+{s.clearBonus}</td></tr>})}</tbody></table>}
  const webPanel = <section className="spider-play-panel spider-web-panel"><h3 className="spider-play-heading">{t.board} <span>{progress?.cleared||0}/{SPIDER_COUNT}</span></h3>
          <div className="spider-web-list spider-web-radial">
            <svg className="spider-web-lines" viewBox="0 0 320 180" preserveAspectRatio="none" aria-hidden="true">
              {[.33,.66,1].map(r=><polygon key={r} points={Array.from({length:8},(_,i)=>{const a=i*Math.PI/4-Math.PI/2;return `${160+124*r*Math.cos(a)},${90+73*r*Math.sin(a)}`}).join(' ')} />)}
              {Array.from({length:8},(_,i)=>{const a=i*Math.PI/4-Math.PI/2;return <line key={i} x1={160} y1={90} x2={160+124*Math.cos(a)} y2={90+73*Math.sin(a)}/>})}
            </svg>
            <div className="spider-web-center"><small>{t.objective}</small><strong>{progress?.finished?'✓':preview?.bust?'BUST':preview?.remaining??progress?.remaining??0}</strong></div>
            {state.targets.map((target,i)=>{const done=Boolean(progress&&i<displayIndex);const current=Boolean(progress&&!progress.finished&&i===displayIndex);const a=i*Math.PI/4-Math.PI/2;return <div key={`${active?.id}-${i}`} style={{left:`${50+38.75*Math.cos(a)}%`,top:`${50+40.55*Math.sin(a)}%`}} className={`spider-web-cell${done?' done':''}${current?' current':''}`} aria-label={`${i+1}: ${done?'✓':target}`}><svg className="spider-creature" viewBox="0 0 48 32" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">{[0,1,2,3].map(n=><g key={n}><path d={`M17 ${11+n*3} L${8-n} ${3+n*7} L2 ${8+n*7}`}/><path d={`M31 ${11+n*3} L${40+n} ${3+n*7} L46 ${8+n*7}`}/></g>)}</g><ellipse cx="24" cy="13" rx="10" ry="10" fill="currentColor"/><circle cx="24" cy="22" r="8" fill="currentColor"/><circle cx="21" cy="21" r="2" fill="#fff"/><circle cx="27" cy="21" r="2" fill="#fff"/></svg><strong>{done?'✓':current?displayRemaining:target}</strong><small>#{i+1}</small></div>})}
          </div>
          
        </section>;
  const visiblePlayers = [active, ...state.players.filter(p=>p.id!==active?.id)].filter((p): p is NonNullable<typeof active> => Boolean(p)).slice(0,4);
  return <div data-spider-play data-mss-native-play-layout="1" className="spider-screen">
    <PageHeader tickerSrc={tickerSpider} tickerAlt="SPIDER" tickerFit="contain" tickerHeight={64} left={<BackDot color="#d95dfc" glow="#d95dfc88" title={t.return} onClick={back}/>} tickerBottomGap={0}/>
    <main className="spider-play-layout">
      <div className="spider-play-col spider-overview">
        <section className="spider-play-panel spider-hero">
          {avatarSrc&&<img className="spider-hero-avatar" alt="" src={avatarSrc}/>}
          <div className="spider-hero-info"><small>{t.playing} · {progress?.rounds||0}/{SPIDER_MAX_ROUNDS}</small><div style={{display:'flex',gap:7,alignItems:'center',marginTop:5}}>{active&&<ProfileAvatar profile={active} size={49} showStars={false}/>}<div style={{minWidth:0}}><b>{active?.name||'—'}</b><strong>{progress?.score||0} PTS</strong></div></div></div>
          <button type="button" className="spider-hero-target" onClick={()=>setOverlay('web')} aria-label={t.board}><small>{t.objective} {Math.min(SPIDER_COUNT,displayIndex+1)}/{SPIDER_COUNT}</small><strong>{preview?.bust?'BUST':preview?.remaining??progress?.remaining??0}</strong><small>{en?'OPEN WEB':'OUVRIR LA TOILE'}</small></button>
        </section>
        <section className="spider-play-panel spider-player-art"><h3 className="spider-play-heading">{t.scores}<button className="spider-text-link" onClick={()=>setOverlay('ranking')}>{state.players.length} · {en?'ALL':'TOUS'} ›</button></h3><div className="spider-score-strip">{visiblePlayers.map(p=>{const s=state.perPlayer[p.id];return <button key={p.id} title={p.name} className={p.id===active?.id?'active':''} onClick={()=>setOverlay('ranking')}><div className="spider-score-identity"><ProfileAvatar profile={p} size={29} showStars={false}/><b>{p.name}{s.finished?' ✓':''}</b></div><span>{s.score} <small>pts</small></span><small>{s.cleared}/8 · {s.rounds}/15</small></button>})}</div></section>
        <div className="spider-compact-kpis"><span>{t.round} <b>{Math.min(SPIDER_MAX_ROUNDS,(progress?.rounds||0)+1)}/{SPIDER_MAX_ROUNDS}</b></span><button onClick={()=>setOverlay('web')}>{t.spiders} <b>{progress?.cleared||0}/8</b></button><button onClick={()=>setOverlay('stats')}>{t.combo} <b>×{progress?.combo||0}</b></button></div>
        <button className="spider-mini-web" onClick={()=>setOverlay('web')} aria-label={t.board}>{state.targets.map((target,i)=><span key={i} className={i<displayIndex?'done':i===displayIndex?'current':''}>{i<displayIndex?'✓':i===displayIndex?displayRemaining:target}</span>)}</button>
        {effect&&<div key={effect.key} className={`spider-event ${effect.kind}`} role="status"><strong>{effect.label}</strong><small>{effect.detail}</small></div>}
        <div className="spider-landscape-web">{webPanel}</div>
      </div>
      <div className="spider-play-col spider-entry"><section className="spider-play-panel spider-input-panel"><h3 className="spider-play-heading">{t.current} <span>{darts.length}/3</span></h3>
        <div className="spider-hit-row">{[0,1,2].map(i=><button key={i} data-hit={darts[i] ? darts[i].v===0?'miss':darts[i].v===25?darts[i].mult===2?'bull':'half':darts[i].mult===3?'triple':darts[i].mult===2?'double':'single':'empty'} disabled={i>=darts.length||activeIsBot||state.finished} onClick={()=>setDarts(d=>d.slice(0,i))}><small>#{i+1}</small>{checkedDarts[i] ? en&&checkedDarts[i]==='1/2 BULL'?'25 BULL':checkedDarts[i] : '—'}</button>)}</div>
        <div className="spider-visit-message" role="status">{botThinking?t.bot:preview?.bust?'BUST':notice|| (dartboardHelp?`${t.help} : ${guidance?.map(spiderDartLabel).join(' · ')}`:latestVisit?(latestVisit.bust?'BUST':en?`${latestVisit.cleared} spiders cleared`:latestVisit.message):'')}</div>
        {!state.finished ? activeIsBot ? <div style={{textAlign:'center',margin:'auto',fontSize:17,fontWeight:850,color:'#cfb2dd'}}>{t.bot} · {active?.name}</div> : <div className="spider-keypad-wrap" ref={inputRef}>
          {config.scoreInputMethod==='dartboard' ? <><div className="spider-board-wrap"><DartboardClickable size={boardSize} multiplier={mult} disabled={botThinking||darts.length>=3} onHit={(segment,m)=>add(segment,m)} guideTargets={dartboardHelp?[{segment:dartboardHelp.v,ring:dartboardHelp.v===25?dartboardHelp.mult===2?'dbull':'bull':dartboardHelp.mult===3?'triple':dartboardHelp.mult===2?'double':'number',color:'#d95dfc'}]:[]} guideLabel={dartboardHelp?`${t.help} ${spiderDartLabel(dartboardHelp)}`:undefined} /></div><div className="spider-actions"><button onClick={cancel}>{t.undo}</button><button onClick={()=>add(0,1)}>MISS</button><button onClick={()=>add(25,1)}>1/2 BULL</button><button onClick={()=>add(25,2)}>BULL</button><button onClick={()=>commit(darts)} disabled={!darts.length}>{t.validate}</button></div></> : <Keypad currentThrow={darts as any} multiplier={mult} onSimple={()=>setMult(1)} onDouble={()=>setMult(2)} onTriple={()=>setMult(3)} onCancel={cancel} onBackspace={()=>setDarts(d=>d.slice(0,-1))} onNumber={n=>add(n)} onBull={bull=>add(25,bull===50?2:1)} onValidate={()=>commit(darts)} validateDisabled={!darts.length||botThinking} onBullValue={m=>add(25,m)} latchMultiplier safeBottomPad={false} hidePreview centerSlot={<div style={{color:'#ecc2ff',fontWeight:1000,textAlign:'center',fontSize:13}}>{preview?.bust?'BUST':`${preview?.remaining??progress?.remaining??0} PTS`}<div style={{fontSize:9,color:'#a2a3b8'}}>{darts.length}/3</div></div>} />}

        </div> : <button className="spider-hero-target" style={{margin:'auto',fontWeight:950}} onClick={()=>setOverlay('end')}>{t.finish}<br/>{winnerLabel}<small>{en?'OPEN RESULTS':'OUVRIR LES RÉSULTATS'}</small></button>}
      </section></div>
    </main>
    <nav className="spider-play-nav" aria-label={en?'Game tools':'Outils de partie'}>{([['rules',t.rules,'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 11v6 M12 7h.01'],['config',en?'SETUP':'CONFIG','M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6'],['ranking',en?'PLAYERS':'JOUEURS','M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-4 M16 3a4 4 0 0 1 0 8'],['actions',t.actions,'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2 2 M16.4 16.4l2 2 M18.4 5.6l-2 2 M7.6 16.4l-2 2 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8'],['stats',t.stats,'M4 20V10 M10 20V4 M16 20v-7 M22 20H2']] as [Overlay,string,string][]).map(([id,label,path])=><button type="button" key={id} onClick={()=>setOverlay(id)} aria-label={label} aria-haspopup="dialog" aria-pressed={overlay===id}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg><span>{label}</span></button>)}</nav>
    {restore&&<div className="spider-modal-backdrop"><div className="spider-modal"><h2>{en?'Resume SPIDER?':'Reprendre SPIDER ?'}</h2><p>{en?'A previous game has been found.':'Une partie précédente a été trouvée.'}</p><div className="spider-end-actions"><button onClick={()=>restoreChoice(true)}>{en?'RESUME':'REPRENDRE'}</button><button onClick={()=>{if(!restore.state.finished||window.confirm(en?'Discard unsaved result?':'Abandonner le résultat non enregistré ?'))restoreChoice(false);}}>{en?'NEW GAME':'NOUVELLE PARTIE'}</button></div></div></div>}
    {overlay!=='none'&&<div className="spider-modal-backdrop" role="presentation" onClick={()=>setOverlay('none')}><div className="spider-modal" role="dialog" aria-modal="true" aria-label={overlay} onClick={e=>e.stopPropagation()}>
      <div className="spider-modal-title"><h2>{overlay==='end'?t.finish:overlay==='ranking'?t.ranking:overlay==='stats'?t.stats:overlay==='history'?t.history:overlay==='actions'?t.actions:overlay==='web'?t.board:overlay==='config'?(en?'GAME SETTINGS':'CONFIGURATION'):t.rules}</h2><button type="button" aria-label={t.close} onClick={()=>setOverlay('none')}>×</button></div>
      {(overlay==='ranking'||overlay==='end')&&overlayTable()}
      {overlay==='end'&&<><p role="status">{saveStatus==='saved'?(en?'Result saved':'Résultat enregistré'):saveStatus==='error'?(en?'Save failed — retry available':'Échec de sauvegarde — réessayer'):en?'Saving result…':'Enregistrement du résultat…'}</p>{saveStatus==='error'&&<button onClick={()=>setSaveAttempt(n=>n+1)}>{en?'RETRY SAVE':'RÉESSAYER'}</button>}{config.challengeId&&<p role="status">{(state.perPlayer[config.selectedIds[0]]?.cleared||0)>=(spiderChallengePreset(config.challengeId)?.goal||8)?(en?'GOAL ACHIEVED':'OBJECTIF RÉUSSI'):(en?'GOAL NOT MET':'OBJECTIF NON ATTEINT')}</p>}<div className="spider-result-hero"><small>{t.winner}</small><strong>{winnerLabel}</strong><b>{standing[0]?.score||0} PTS</b></div><div className="spider-result-records">{[{label:en?'Best combo':'Meilleur combo',value:Math.max(0,...state.players.map(p=>state.perPlayer[p.id].bestCombo)),prefix:'×'},{label:en?'Spiders cleared':'Araignées éliminées',value:Math.max(0,...state.players.map(p=>state.perPlayer[p.id].cleared)),prefix:''},{label:en?'Clear bonus':'Bonus CLEAR',value:Math.max(0,...state.players.map(p=>state.perPlayer[p.id].clearBonus)),prefix:'+'}].map(r=><div key={r.label}><small>{r.label}</small><strong>{r.prefix}{r.value}</strong></div>)}</div>{overlayStats()}</>}

      {overlay==='stats'&&overlayStats()}
      {overlay==='web'&&webPanel}
      {overlay==='config'&&<div className="spider-summary-table">{[[en?'Difficulty':'Difficulté',config.difficulty],[en?'Finish':'Sortie',config.outRule],[en?'Bull rule':'Règle BULL',config.bullRule],[en?'Participants':'Participants',config.participantMode],[en?'Input':'Saisie',config.scoreInputMethod]].map(([label,value])=><div key={label}><span>{label}</span><b>{String(value).toUpperCase()}</b></div>)}<button className="spider-text-link" onClick={back}>{t.return}</button></div>}
      {overlay==='rules'&&<SpiderRules english={en}/>}
      {overlay==='history'&&<div style={{maxHeight:350,overflow:'auto'}}>{[...state.history].reverse().map((v,i)=><div key={i} style={{borderBottom:'1px solid #33334d',padding:'8px 0',fontSize:11}}><b>{state.players.find(p=>p.id===v.playerId)?.name}</b> · {t.round} {v.round}: {v.darts.map(spiderDartLabel).join(' · ')} · {v.message} · +{v.points} pts</div>)}</div>}
      {overlay==='actions'&&<div className="spider-actions"><button disabled={state.finished||activeIsBot||botThinking||!!darts.length||!storageReady||!!restore} onClick={()=>{commit([{v:0,mult:1},{v:0,mult:1},{v:0,mult:1}]);setOverlay('none');}}>{t.next} · MISS ×3</button><button onClick={()=>setOverlay('history')}>{t.history}</button>{state.finished&&<button onClick={()=>setOverlay('end')}>{t.finish}</button>}<button onClick={cancel} disabled={state.finished||activeIsBot||botThinking||(!undo.length&&!darts.length)}>{t.undo}</button><button onClick={back}>{t.return}</button></div>}
      <div className="spider-end-actions"><button onClick={()=>setOverlay('none')}>{t.close}</button>{overlay==='end'&&<><button disabled={saveStatus!=='saved'} onClick={restart}>{t.replay}</button><button disabled={saveStatus!=='saved'} onClick={()=>go?.('statsHub',{tab:'history'})}>{t.history}</button></>}</div>
    </div></div>}
  </div>;
}
