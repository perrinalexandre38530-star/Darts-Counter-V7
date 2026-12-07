import React from 'react';
import BackDot from '../components/BackDot';
import PageHeader from '../components/PageHeader';
import Keypad from '../components/Keypad';
import DartboardClickable from '../components/DartboardClickable';
import ProfileAvatar from '../components/ProfileAvatar';
import { useLang } from '../contexts/LangContext';
import {
  createSpiderState, playSpiderVisit, normalizeSpiderConfig, spiderActivePlayer,
  spiderDartScore, spiderDartLabel, spiderCheckout, spiderBotVisit, spiderStandings,
  SPIDER_COUNT, SPIDER_MAX_ROUNDS,
  type SpiderConfig, type SpiderDart, type SpiderState,
} from '../lib/gameEngines/spiderEngine';
import tickerSpider from '../assets/tickers/ticker_spider.webp';
import { SpiderRules } from './SpiderConfig';
import '../styles/spider.css';

const SAVE='dc_spider_autosave_v1';
type Overlay='none'|'rules'|'ranking'|'stats'|'history'|'end'|'actions';
function matchSignature(config: SpiderConfig) { return JSON.stringify([config.selectedIds,config.difficulty,config.outRule,config.bullRule,config.participantMode,config.teamConfigs]); }
function getSave(config: SpiderConfig) { try { const saved=JSON.parse(localStorage.getItem(SAVE)||'null'); return saved?.signature===matchSignature(config) && saved?.state?.perPlayer && Array.isArray(saved?.state?.history) && !saved.state.finished ? saved : null; } catch { return null; } }
function normalizeDart(v:number,mult:1|2|3):SpiderDart { return {v:v===25?25:Math.max(0,Math.min(20,v)),mult:v===25?(mult===2?2:1):mult}; }
const LANG={fr:{playing:'JOUEUR ACTIF',objective:'OBJECTIF',round:'TOUR',spiders:'ARAIGNÉES',combo:'COMBO',scores:'SCORES',board:'TOILE DES ARAIGNÉES',current:'VOLÉE EN COURS',undo:'ANNULER',next:'PASSER',validate:'VALIDER',stats:'STATS',ranking:'CLASSEMENT',rules:'RÈGLES',actions:'ACTIONS',visits:'VOLÉES',return:'Retour à la configuration',finish:'PARTIE TERMINÉE',replay:'REJOUER',history:'HISTORIQUE',close:'FERMER',winner:'VAINQUEUR',done:'TERMINÉ',bot:'BOT EN JEU',help:'Aide checkout',noDart:'Fléchette en attente'},en:{playing:'ACTIVE PLAYER',objective:'TARGET',round:'ROUND',spiders:'SPIDERS',combo:'COMBO',scores:'SCORES',board:'SPIDER WEB',current:'CURRENT VISIT',undo:'UNDO',next:'PASS',validate:'VALIDATE',stats:'STATS',ranking:'STANDINGS',rules:'RULES',actions:'ACTIONS',visits:'VISITS',return:'Back to setup',finish:'GAME OVER',replay:'PLAY AGAIN',history:'HISTORY',close:'CLOSE',winner:'WINNER',done:'FINISHED',bot:'BOT PLAYING',help:'Checkout tip',noDart:'Waiting for dart'}};

export default function SpiderPlay(props:any) {
  const {lang} = useLang();
  const en = lang!=='fr';
  const t = en?LANG.en:LANG.fr;
  const config = React.useMemo<SpiderConfig>(()=>normalizeSpiderConfig(props.params?.config || props.params || props.config || {}),[]);
  const go = props.go || props.setTab;
  const onFinish = props.onFinish as ((record:any, opts?:{navigate?:boolean})=>void)|undefined;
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
  const [notice,setNotice]=React.useState('');
  const [botThinking,setBotThinking]=React.useState(false);
  const [restore,setRestore]=React.useState<any>(null);
  const [storageReady,setStorageReady]=React.useState(false);
  const matchId=React.useRef(`spider-${Date.now()}-${Math.random().toString(36).slice(2,7)}`);
  const savedMatch=React.useRef('');
  const active=spiderActivePlayer(state);
  const progress=active?state.perPlayer[active.id]:null;
  const activeIsBot=Boolean(active?.isBot || active?.botLevel);
  const standing=spiderStandings(state);
  const latestVisit=state.history[state.history.length-1];
  const guidance=progress && !progress.finished ? spiderCheckout(Math.max(1,progress.remaining-darts.reduce((sum,d)=>sum+spiderDartScore(d,config.bullRule),0)),config.outRule,config.bullRule,3-darts.length) : null;

  React.useEffect(()=>{const found=getSave(config);if(found)setRestore(found);else setStorageReady(true);},[]);
  React.useEffect(()=>{if(!storageReady)return;try {if(state.finished)localStorage.removeItem(SAVE);else if(state.history.length||darts.length)localStorage.setItem(SAVE,JSON.stringify({signature:matchSignature(config),matchId:matchId.current,state,undo:undo.slice(-25),darts}));else localStorage.removeItem(SAVE);}catch{}},[state,undo,darts,storageReady,config]);
  function restoreChoice(resume:boolean){if(resume&&restore){setState(restore.state);setUndo(restore.undo||[]);setDarts(restore.darts||[]);matchId.current=restore.matchId||matchId.current;setNotice(en?'Game restored':'Partie restaurée');}else {try{localStorage.removeItem(SAVE);}catch{}}setRestore(null);setStorageReady(true);}
  function commit(dartList:SpiderDart[]) {
    if(!storageReady||restore||state.finished||!dartList.length||dartList.length>3)return;
    setUndo(history=>[...history.slice(-24),state]);
    setState(previous=>playSpiderVisit(previous,dartList));
    setDarts([]);setMult(1);setNotice('');
  }
  function add(v:number,multiplier?:1|2|3) {
    if(!storageReady||restore||state.finished||activeIsBot||botThinking||darts.length>=3)return;
    const d=normalizeDart(v,multiplier||mult);
    setDarts(previous=>[...previous,d]);setMult(1);
  }
  function cancel(){if(activeIsBot||botThinking)return;if(darts.length){setDarts(list=>list.slice(0,-1));setMult(1);return;}if(undo.length){setState(undo[undo.length-1]);setUndo(list=>list.slice(0,-1));setNotice(en?'Last visit restored':'Volée restaurée');setOverlay('none');}}
  function back(){if(state.history.length&&!state.finished&&!window.confirm(en?'Leave Spider? Progress is saved for resuming.':'Quitter SPIDER ? Tu pourras reprendre cette partie.'))return;go?.('spider_config',config);}
  function restart(){const next=createSpiderState(profiles,config);matchId.current=`spider-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;savedMatch.current='';try{localStorage.removeItem(SAVE);}catch{}setState(next);setUndo([]);setDarts([]);setMult(1);setOverlay('none');setNotice('');}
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
    const now=Date.now();
    const first=standing[0];
    const tied=Boolean(standing[1]&&first.score===standing[1].score&&first.cleared===standing[1].cleared);
    const winnerId=tied?null:first?.id||null;
    const winnerIds=tied?standing.filter(s=>s.score===first.score&&s.cleared===first.cleared).map(s=>s.id):first?[first.id]:[];
    const rows=state.players.map(p=>{const s=state.perPlayer[p.id];const team=config.teamConfigs.find(t=>t.playerIds.includes(p.id));const ownerId=config.participantMode==='teams'?team?.id:p.id;const win=Boolean(ownerId&&winnerIds.includes(ownerId));
      const dartsForPlayer=state.history.filter(v=>v.playerId===p.id);const success=dartsForPlayer.filter(v=>v.cleared>0).length;
      return {id:p.id,playerId:p.id,profileId:p.id,name:p.name,avatarDataUrl:p.avatarDataUrl||p.avatarUrl||p.avatar||null,dartSetId:p.dartSetId||config.playerDartSets[p.id]||null,teamId:team?.id||null,team:team?.id||null,win,winner:win,score:s.score,points:s.score,finalScore:s.score,darts:s.darts,dartsThrown:s.darts,visits:s.visits,rounds:s.rounds,spidersCleared:s.cleared,targetsCleared:s.cleared,clearBonus:s.clearBonus,combo:s.combo,bestCombo:s.bestCombo,busts:s.busts,misses:s.misses,singles:s.singles,doubles:s.doubles,triples:s.triples,bulls:s.bulls,dbulls:s.dbulls,dartPoints:s.dartPoints,avg3DScore:s.darts?Math.round(s.dartPoints/s.darts*300)/100:0,successVisits:success,failedVisits:s.visits-success,perfectVisits:s.perfectRounds,successRate:s.visits?Math.round(success/s.visits*100):0,rawStats:s};
    });
    const teams=config.teamConfigs.map(t=>({...t,players:t.playerIds,score:rows.filter(r=>t.playerIds.includes(r.id)).reduce((acc,r)=>acc+r.score,0),winner:winnerIds.includes(t.id)}));
    const stats={totalDarts:rows.reduce((s,p)=>s+p.darts,0),totalVisits:rows.reduce((s,p)=>s+p.visits,0),spidersCleared:rows.reduce((s,p)=>s+p.spidersCleared,0),totalBUST:rows.reduce((s,p)=>s+p.busts,0),clearBonuses:rows.reduce((s,p)=>s+p.clearBonus,0),durationMs:now-state.startedAt};
    const summary={kind:'spider',sport:'darts',mode:'spider',winnerId,winnerIds,winnerName:tied?(en?'Tie':'Égalité'):first?.name||'—',tied,standings:standing,rankings:standing,players:rows,perPlayer:rows,teams,matchStats:stats,durationMs:stats.durationMs,scoreLine:standing.map(s=>`${s.name} ${s.score}`).join(' • '),game:{mode:'spider',teams}};
    return {id:matchId.current,matchId:matchId.current,kind:'spider',sport:'darts',mode:'spider',status:'finished',createdAt:state.startedAt,updatedAt:now,winnerId,winnerIds,players:rows,teams,summary,game:{mode:'spider',teams},payload:{kind:'spider',sport:'darts',mode:'spider',winnerId,winnerIds,tied,config,players:rows,teams,summary,visits:state.history,visitHistory:state.history,stats:{sport:'darts',mode:'spider',players:rows,teams,match:stats,global:stats},state:{perPlayer:state.perPlayer,targets:state.targets,finished:state.finished}}};
  }
  React.useEffect(()=>{
    if(!state.finished)return;
    setOverlay('end');
    if(savedMatch.current===matchId.current||!onFinish)return;
    try{onFinish(buildHistoryRecord(),{navigate:false});savedMatch.current=matchId.current;}catch(error){console.error('SPIDER history',error);setNotice(en?'Unable to save results':'Impossible d’enregistrer les résultats');}
  },[state.finished]);

  const allDartsForPlayer=active?state.history.filter(v=>v.playerId===active.id):[];
  const avatarSrc=active?.avatarDataUrl||active?.avatarUrl||active?.avatar||'';
  const checkedDarts=darts.map(d=>spiderDartLabel(d));
  const dartboardHelp=guidance?.[0];
  const preview=progress?(() => {let remaining=progress.remaining,index=progress.spiderIndex,bust=false;for(const dart of darts){if(bust||index>=SPIDER_COUNT)break;const value=spiderDartScore(dart,config.bullRule);if(value>remaining || (value===remaining&&config.outRule==='double'&&dart.mult!==2) || (value===remaining&&config.outRule==='master'&&dart.mult===1) || (value>0&&config.outRule==='double'&&remaining-value===1)){bust=true;break;}remaining-=value;if(!remaining){index++;remaining=state.targets[index]||0;}}return {remaining,index,bust};})():null;

  function overlayTable(){return <table><thead><tr><th>#</th><th>{en?'Player / team':'Joueur / équipe'}</th><th>{en?'Spiders':'Araignées'}</th><th>Score</th></tr></thead><tbody>{standing.map((s,i)=><tr key={s.id}><td>{i+1}</td><td>{s.name}</td><td>{s.cleared}/{config.participantMode==='teams'?SPIDER_COUNT*s.playerIds.length:SPIDER_COUNT}</td><td><strong style={{color:'#e4a8ff'}}>{s.score}</strong></td></tr>)}</tbody></table>}
  function overlayStats(){return <table><thead><tr><th>{en?'Player':'Joueur'}</th><th>{en?'Darts':'Flèches'}</th><th>{en?'Rounds':'Tours'}</th><th>BUST</th><th>COMBO</th><th>CLEAR</th></tr></thead><tbody>{state.players.map(p=>{const s=state.perPlayer[p.id];return <tr key={p.id}><td>{p.name}</td><td>{s.darts}</td><td>{s.rounds}</td><td>{s.busts}</td><td>×{s.bestCombo}</td><td>+{s.clearBonus}</td></tr>})}</tbody></table>}
  return <div data-spider-play className="spider-screen">
    <PageHeader tickerSrc={tickerSpider} tickerAlt="SPIDER" tickerFit="contain" tickerHeight={82} left={<BackDot color="#d95dfc" glow="#d95dfc88" title={t.return} onClick={back}/>} right={<button aria-label={t.rules} title={t.rules} style={{width:42,height:42,borderRadius:'50%',border:'1px solid #d95dfc',color:'#ebb4ff',background:'#111322',cursor:'pointer',fontSize:19,fontWeight:950}} onClick={()=>setOverlay('rules')}>i</button>}/>
    <main className="spider-play-layout">
      <div className="spider-play-col">
        <section className="spider-play-panel spider-hero">
          {avatarSrc&&<img className="spider-hero-avatar" alt="" src={avatarSrc}/>}
          <div className="spider-hero-info"><small>{t.playing} · {progress?.rounds||0}/{SPIDER_MAX_ROUNDS}</small><div style={{display:'flex',gap:7,alignItems:'center',marginTop:5}}>{active&&<ProfileAvatar profile={active} size={49} showStars={false}/>}<div style={{minWidth:0}}><b>{active?.name||'—'}</b><strong>{progress?.score||0} PTS</strong></div></div></div>
          <div className="spider-hero-target"><small>{t.objective} {Math.min(SPIDER_COUNT,(progress?.spiderIndex||0)+1)}/{SPIDER_COUNT}</small><strong>{preview?.bust?'BUST':preview?.remaining??progress?.remaining??0}</strong></div>
        </section>
        <section className="spider-play-panel"><h3 className="spider-play-heading">{t.board} <span>{progress?.cleared||0}/{SPIDER_COUNT}</span></h3>
          <div className="spider-web-list">{state.targets.map((target,i)=>{const done=Boolean(progress&&i<progress.spiderIndex);const current=Boolean(progress&&i===progress.spiderIndex);return <div key={i} className={`spider-web-cell${done?' done':''}${current?' current':''}`}><span className="spider-emoji">{done?'🔥':'🕷️'}</span><strong>{target}</strong><small>{done?'✓':current?t.objective:`#${i+1}`}</small></div>})}</div>
        </section>
        <section className="spider-play-panel spider-player-art"><h3 className="spider-play-heading">{t.scores}</h3><div className="spider-score-strip">{state.players.map(p=>{const s=state.perPlayer[p.id];return <button key={p.id} title={p.name} className={p.id===active?.id?'active':''} onClick={()=>setOverlay('ranking')}><b>{p.name}{s.finished?' ✓':''}</b><span>{s.score} <small>pts</small></span><small>{s.cleared}/8 · {s.rounds}/15</small></button>})}</div></section>
        <section className="spider-play-panel"><div className="spider-play-information"><div><small>{t.round}</small><strong>{Math.min(SPIDER_MAX_ROUNDS,(progress?.rounds||0)+1)}/{SPIDER_MAX_ROUNDS}</strong></div><div><small>{t.spiders}</small><strong>{progress?.cleared||0}/{SPIDER_COUNT}</strong></div><div><small>{t.combo}</small><strong>×{progress?.combo||0}</strong></div></div><div className="spider-actions" style={{marginTop:9}}>{(['rules','ranking','stats','history','actions'] as Overlay[]).map((id,i)=><button onClick={()=>setOverlay(id)} key={id} title={['Règles','Classement','Stats','Volées','Actions'][i]}>{['ⓘ','▥','▤','◴','⚙'][i]} <span>{[t.rules,t.ranking,t.stats,t.visits,t.actions][i]}</span></button>)}</div></section>
      </div>
      <div className="spider-play-col"><section className="spider-play-panel spider-input-panel"><h3 className="spider-play-heading">{t.current} <span>{darts.length}/3</span></h3>
        <div className="spider-hit-row">{[0,1,2].map(i=><button key={i} disabled={i>=darts.length||activeIsBot} onClick={()=>setDarts(d=>d.slice(0,i))}><small>#{i+1}</small>{checkedDarts[i]||'—'}</button>)}</div>
        <div className="spider-visit-message" role="status">{botThinking?t.bot:preview?.bust?'BUST':notice|| (latestVisit?.message || (dartboardHelp?`${t.help} : ${spiderDartLabel(dartboardHelp)}`:''))}</div>
        {!state.finished ? activeIsBot ? <div style={{textAlign:'center',margin:'auto',fontSize:17,fontWeight:850,color:'#cfb2dd'}}>{t.bot} · {active?.name}</div> : <div className="spider-keypad-wrap">
          {config.scoreInputMethod==='dartboard' ? <><div style={{margin:'0 auto',maxWidth:360}}><DartboardClickable multiplier={mult} disabled={botThinking||darts.length>=3} onHit={(segment,m)=>add(segment,m)} guideTargets={dartboardHelp?[{segment:dartboardHelp.v,ring:dartboardHelp.v===25?dartboardHelp.mult===2?'dbull':'bull':dartboardHelp.mult===3?'triple':dartboardHelp.mult===2?'double':'number',color:'#d95dfc'}]:[]} guideLabel={dartboardHelp?`${t.help} ${spiderDartLabel(dartboardHelp)}`:undefined} /></div><div className="spider-actions"><button onClick={cancel}>{t.undo}</button><button onClick={()=>add(0,1)}>MISS</button><button onClick={()=>add(25,1)}>1/2 BULL</button><button onClick={()=>add(25,2)}>BULL</button><button onClick={()=>commit(darts)} disabled={!darts.length}>{t.validate}</button></div></> : <Keypad currentThrow={darts as any} multiplier={mult} onSimple={()=>setMult(1)} onDouble={()=>setMult(2)} onTriple={()=>setMult(3)} onCancel={cancel} onBackspace={()=>setDarts(d=>d.slice(0,-1))} onNumber={n=>add(n)} onBull={bull=>add(25,bull===50?2:1)} onValidate={()=>commit(darts)} validateDisabled={!darts.length||botThinking} safeBottomPad hidePreview centerSlot={<div style={{color:'#ecc2ff',fontWeight:1000,textAlign:'center',fontSize:13}}>{preview?.bust?'BUST':`${preview?.remaining??progress?.remaining??0} PTS`}<div style={{fontSize:9,color:'#a2a3b8'}}>{darts.length}/3</div></div>} />}
          <div className="spider-actions"><button onClick={()=>commit([{v:0,mult:1},{v:0,mult:1},{v:0,mult:1}])} disabled={!!darts.length}>{t.next} · MISS ×3</button><button onClick={cancel} disabled={!undo.length&&!darts.length}>{t.undo}</button></div>
        </div> : <div style={{margin:'auto',fontWeight:950,color:'#cfa1ea',textAlign:'center'}}>{t.finish}<br/>{standing[0]?.name||'—'}</div>}
      </section></div>
    </main>
    {restore&&<div className="spider-modal-backdrop"><div className="spider-modal"><h2>{en?'Resume SPIDER?':'Reprendre SPIDER ?'}</h2><p>{en?'A previous game has been found.':'Une partie précédente a été trouvée.'}</p><div className="spider-end-actions"><button onClick={()=>restoreChoice(true)}>{en?'RESUME':'REPRENDRE'}</button><button onClick={()=>restoreChoice(false)}>{en?'NEW GAME':'NOUVELLE PARTIE'}</button></div></div></div>}
    {overlay!=='none'&&<div className="spider-modal-backdrop" role="presentation" onClick={()=>setOverlay('none')}><div className="spider-modal" role="dialog" aria-modal="true" aria-label={overlay} onClick={e=>e.stopPropagation()}>
      <h2>{overlay==='end'?t.finish:overlay==='ranking'?t.ranking:overlay==='stats'?t.stats:overlay==='history'?t.history:overlay==='actions'?t.actions:t.rules}</h2>
      {(overlay==='ranking'||overlay==='end')&&overlayTable()}
      {overlay==='end'&&<p style={{fontWeight:950,color:'#eaa3ff'}}>{t.winner}: {standing[0]?.name||'—'}</p>}
      {overlay==='stats'&&overlayStats()}
      {overlay==='rules'&&<SpiderRules english={en}/>}
      {overlay==='history'&&<div style={{maxHeight:350,overflow:'auto'}}>{[...state.history].reverse().map((v,i)=><div key={i} style={{borderBottom:'1px solid #33334d',padding:'8px 0',fontSize:11}}><b>{state.players.find(p=>p.id===v.playerId)?.name}</b> · {t.round} {v.round}: {v.darts.map(spiderDartLabel).join(' · ')} · {v.message} · +{v.points} pts</div>)}</div>}
      {overlay==='actions'&&<div className="spider-actions"><button onClick={cancel} disabled={activeIsBot||!undo.length}>{t.undo}</button><button onClick={back}>{t.return}</button></div>}
      <div className="spider-end-actions"><button onClick={()=>setOverlay('none')}>{t.close}</button>{overlay==='end'&&<><button onClick={restart}>{t.replay}</button><button onClick={()=>go?.('statsHub',{tab:'history'})}>{t.history}</button></>}</div>
    </div></div>}
  </div>;
}
