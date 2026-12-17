import { readOwner, accountAccess, bindOwner, OWNER_KEY } from './owner';
import { useAuthOnline } from '../hooks/useAuthOnline';
import { mergeJunior } from './merge';
import { appendSession, newSessionId, type Entry } from './journal';
import { readPreferences, writePreferences, readPin, makePin, verifyPin, validPin, PIN_KEY } from './parent';
import { speakKids, stopVoice } from './voice';
import React, { useState, useEffect, useRef } from 'react';
import { useLang } from '../contexts/LangContext';
import './kids.css';
import KidsArt from './KidsArt';
import { load, save, exportJunior, importJunior, start, throwResult, record, recordGame, type Junior, type Level, type Session } from './engine';
import { available, beginGame, playThrow, finished as gameFinished, objective, rewardIcon, GAMES, type GameRun } from './games';
import { progression } from './progression';
import { MISSIONS, accessible, recommend, beginMission, missionThrow, recordMission, type AcademyRun } from './academy';
import { FAMILY_GAMES, beginFamily, playFamilyThrow, familyObjective, rivalLabel, botHit, finished as familyFinished, type RivalKind, type FamilyRun } from './family';

type Origin = 'games' | 'training' | 'profiles';
type View = 'home' | 'parents' | 'play' | 'result' | 'catalog' | 'game' | 'gameResult' | 'academy' | 'mission' | 'missionResult' | 'progress' | 'medals' | 'diploma' | 'family' | 'familyPlay' | 'familyResult';

export default function KidsPage({ go, origin }: { go: (tab: Origin) => void; origin: Origin }) {
  const auth=useAuthOnline();
  const {lang}=useLang(); const fr=lang==='fr';
  const account=auth.ready&&auth.status==='signed_in'?auth.userId:null;
  const [revision,setRevision]=useState(0);
  useEffect(()=>{const refresh=(e:StorageEvent)=>{if(e.key===OWNER_KEY||e.key===null)setRevision(n=>n+1);};window.addEventListener('storage',refresh);return ()=>window.removeEventListener('storage',refresh);},[]);
  const owner=readOwner(localStorage);
  if(!accountAccess(owner,auth.ready,account))return <main className="mss-kids"><header><button onClick={()=>go(origin)}>← {fr?'Retour':'Back'}</button><h1>MSS KIDS</h1></header><section><h2>{fr?'Espace Junior privé':'Private Junior area'}</h2><p>{owner.kind==='unavailable'?(fr?'Rattachement local indisponible. Aucune donnée effacée.':'Local ownership unavailable. No data erased.'):(fr?'Connectez le compte adulte associé sur cet appareil. Les profils restent conservés.':'Sign in to the linked adult account on this device. Profiles are preserved.')}</p></section></main>;
  return <KidsContent key={JSON.stringify([account,revision,owner.kind])} go={go} origin={origin} account={account} onBound={()=>setRevision(n=>n+1)}/>;
}
function KidsContent({ go, origin, account, onBound }: { go: (tab: Origin) => void; origin: Origin; account:string|null; onBound:()=>void }) {
  const { lang } = useLang();
  const fr = lang === 'fr';
  const t = (a: string, b: string) => (fr ? a : b);

  const [profiles, setProfiles] = useState(load);
  const [id, setId] = useState('');
  const [view, setView] = useState<View>(origin === 'profiles' ? 'parents' : 'home');
  const [prefs,setPrefs]=useState(readPreferences);
  const [unlocked,setUnlocked]=useState(false);
  const [pin,setPin]=useState(''); const [confirmPin,setConfirmPin]=useState('');
  const [stored,setStored]=useState(()=>{try{return readPin();}catch{return 'unavailable';}});
  const [busy,setBusy]=useState(false); const [changePin,setChangePin]=useState(false);
  const [blockedUntil,setBlockedUntil]=useState(0);
  useEffect(()=>{if(!blockedUntil)return;const timer=window.setTimeout(()=>setBlockedUntil(0),Math.max(0,blockedUntil-Date.now()));return ()=>window.clearTimeout(timer);},[blockedUntil]); const failures=useRef(0);
  const gateEpoch=useRef(0);
  const sessionId=useRef('');
  const latestProfiles=useRef(profiles);
  latestProfiles.current=profiles;
  function lock(){gateEpoch.current++;setUnlocked(false);setPin('');setConfirmPin('');setChangePin(false);setReady(false);}
  useEffect(()=>()=>{gateEpoch.current++;stopVoice();},[]);
  useEffect(()=>{if(view!=='parents'&&unlocked){lock();}},[view,unlocked]);
  async function access(){
    if(busy||Date.now()<blockedUntil)return;
    if(!validPin(pin)){setError(t('Code de 4 à 8 chiffres requis.','Enter 4 to 8 digits.'));return;}
    const epoch=gateEpoch.current;setBusy(true);
    try{
      if(changePin&&!unlocked)return;
      if(!stored||changePin){if(pin!==confirmPin){setError(t('Les codes sont différents.','PINs do not match.'));return;}const value=await makePin(pin);if(epoch!==gateEpoch.current)return;localStorage.setItem(PIN_KEY,value);setStored(value);}
      else if(!await verifyPin(pin,stored)){if(epoch!==gateEpoch.current)return;failures.current++;if(failures.current>=5){setBlockedUntil(Date.now()+30000);failures.current=0;}setError(t('Code incorrect. Après cinq essais, attendre 30 secondes.','Incorrect PIN. After five attempts, wait 30 seconds.'));return;}
      if(epoch!==gateEpoch.current)return;setUnlocked(true);setChangePin(false);setPin('');setConfirmPin('');setError('');failures.current=0;
    }catch{if(epoch===gateEpoch.current)setError(t('Protection locale indisponible sur cet appareil.','Local protection unavailable on this device.'));}finally{setBusy(false);}
  }
  function downloadJunior(){if(!unlocked)return;try{const url=URL.createObjectURL(new Blob([exportJunior(profiles)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='MSS-KIDS-backup.json';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{setError(t('Export impossible.','Export failed.'));}}
  async function restoreJunior(file:File){if(!unlocked)return;const epoch=gateEpoch.current;try{if(file.size>2000000)throw Error('File too large');const incoming=importJunior(await file.text());if(epoch!==gateEpoch.current)return;const local=latestProfiles.current;const result=mergeJunior(local,incoming);const summary=t(`Ajouter ${result.added} profils, fusionner ${result.merged} profils et récupérer ${result.sessions} séances ?`,`Add ${result.added} profiles, merge ${result.merged} profiles and recover ${result.sessions} sessions?`);const warning=result.conflicts.length?t(`\nProfils incompatibles conservés sans changement : ${result.conflicts.join(', ')}.`,`\nConflicting profiles kept unchanged: ${result.conflicts.join(', ')}.`):'';if(!window.confirm(summary+warning))return;if(persist(result.profiles)){setId('');setReady(false);if(warning)setError(warning);}}catch{if(epoch===gateEpoch.current)setError(t('Fichier Junior invalide. Aucune donnée remplacée.','Invalid Junior backup. No data replaced.'));}}
  function preferences(next:typeof prefs){try{writePreferences(next);setPrefs(next);if(!next.voice)stopVoice();setError('');}catch{setError(t('Impossible de sauvegarder les réglages.','Could not save settings.'));}}
  const [name, setName] = useState('');
  const [level, setLevel] = useState<Level>('discovery');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const [run, setRun] = useState<GameRun | null>(null);
  const [mission, setMission] = useState<AcademyRun | null>(null);
  const [familyRun, setFamilyRun] = useState<FamilyRun | null>(null);
  const [colors, setColors] = useState(false);
  const [rival, setRival] = useState<RivalKind>('adult');

  const current = profiles.find((p) => p.id === id);
  const progress = current ? progression(current) : null;
  const levels: [Level, string, string][] = [
    ['discovery', t('Toucher la cible', 'Hit the target'), '🌈'],
    ['numbers', t('Trouver les chiffres', 'Find the numbers'), '🔢'],
    ['precision', t('Viser un secteur', 'Aim at a sector'), '🎯'],
  ];

  const voicePrompt = view==='play'&&session ? (session.level==='discovery'?t('Touche la cible !','Hit the target!'):t('Trouve le numéro ','Find number ')+session.target) : view==='mission'&&mission ? (mission.range===1?t('Touche la cible !','Hit the target!'):t('Trouve le numéro ','Find number ')+mission.target) : view==='game'&&run ? objective(run,fr,colors) : view==='familyPlay'&&familyRun ? familyObjective(familyRun,fr) : ['result','missionResult','gameResult','familyResult'].includes(view)?t('Bravo pour tes efforts !','Great effort!'):'';
  useEffect(()=>{if(prefs.voice&&voicePrompt)speakKids(voicePrompt,fr);return stopVoice;},[prefs.voice,voicePrompt,fr,view,session?.attempts,mission?.attempts,run?.attempts,familyRun?.turn,familyRun?.round]);
  function persist(next: Junior[]) {
    try {
      if(!accountAccess(readOwner(localStorage),true,account))throw Error("Account mismatch");
      save(next);
      latestProfiles.current=next;
      setProfiles(next);
      setError('');
      return true;
    } catch {
      setError(t('Stockage local indisponible.', 'Local storage unavailable.'));
      return false;
    }
  }

  function create() {
    const nickname = name.trim().slice(0, 24);
    if (!nickname || !unlocked) return;
    const p: Junior = { id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`, nickname, level, attempts: 0, hits: 0, sessions: 0 };
    if (persist([...profiles, p])) {
      setId(p.id);
      setName('');
      setView('home');
    }
  }

  function updateCurrent(updater: (p: Junior) => Junior) {
    if (!current) return false;
    return persist(latestProfiles.current.map((p) => (p.id === current.id ? updater(p) : p)));
  }

  function logSession(kind:Entry['kind'],activity:string,attempts:number,hits:number,apply:(p:Junior)=>Junior){
    try{return updateCurrent(p=>appendSession(p,{id:sessionId.current,kind,activity,attempts,hits,at:Date.now()},apply));}catch{setError(t('Séance non enregistrée.','Session not saved.'));return false;}
  }
  function submit(hit: boolean) {
    if (!session || !current || session.attempts >= session.limit) return;
    const next = throwResult(session, hit);
    setSession(next);
    if (next.attempts === next.limit) {
      logSession('free',next.level,next.attempts,next.hits,p => record(p,next));
      setView('result');
    }
  }

  function submitGame(hit: boolean) {
    if (!run || !current || gameFinished(run)) return;
    const next = playThrow(run, hit);
    setRun(next);
    if (gameFinished(next)) {
      logSession('game',next.id,next.attempts,next.hits,p => recordGame(p,next));
      setView('gameResult');
    }
  }

  function submitMission(hit: boolean) {
    if (!mission || !current || mission.attempts >= mission.limit) return;
    const next = missionThrow(mission, hit);
    setMission(next);
    if (next.attempts === next.limit) {
      logSession('academy',next.id,next.attempts,next.hits,p => ({ ...p, academy: recordMission(p.academy ?? {}, next), sessions: p.sessions + 1, attempts: p.attempts + next.attempts, hits: p.hits + next.hits }));
      setView('missionResult');
    }
  }

  function submitFamily(hit: boolean) {
    if (!familyRun || !current || familyFinished(familyRun)) return;
    const next = playFamilyThrow(familyRun, hit);
    setFamilyRun(next);
    if (familyFinished(next)) {
      const junior = next.players[0];
      logSession('family',next.id,junior.throws,junior.hits,p => ({ ...p, sessions: p.sessions + 1, attempts: p.attempts + junior.throws, hits: p.hits + junior.hits }));
      setView('familyResult');
    }
  }

  function runBotTurn() {
    if (!familyRun || familyRun.rival !== 'bot' || familyRun.turn !== 1 || familyFinished(familyRun)) return;
    submitFamily(botHit(familyRun));
  }

  function back() {
    if(view==='parents'){lock();if(origin==='profiles')go(origin);else setView('home');return;}
    if (view === 'medals' || view === 'diploma') { setView('progress'); return; }
    if (view === 'progress' || view === 'academy' || view === 'family') { setView('home'); return; }
    if (view === 'mission' || view === 'missionResult') {
      if (view === 'mission' && !window.confirm(t('Quitter cette mission sans enregistrer ?', 'Leave this mission without saving?'))) return;
      setMission(null); setView('academy'); return;
    }
    if (view === 'catalog') { setView('home'); return; }
    if (view === 'game' || view === 'gameResult') {
      if (view === 'game' && !window.confirm(t('Quitter ce jeu sans enregistrer ?', 'Leave this game without saving?'))) return;
      setRun(null); setView('catalog'); return;
    }
    if (view === 'familyPlay' || view === 'familyResult') {
      if (view === 'familyPlay' && !window.confirm(t('Quitter ce mode famille sans enregistrer ?', 'Leave this family mode without saving?'))) return;
      setFamilyRun(null); setView('family'); return;
    }
    if (view === 'home') { go(origin); return; }
    if (view === 'play' && !window.confirm(t('Quitter cet exercice sans enregistrer ?', 'Leave without saving this exercise?'))) return;
    setView('home');
    setSession(null);
  }

  function familyWinnerLabel(run: FamilyRun) {
    if (run.winner === 'team') return t('Toute la famille a gagné !', 'The whole family won!');
    if (run.winner === 'effort') return t('Bravo pour vos efforts en équipe !', 'Great teamwork!');
    if (run.winner === 'draw') return t('Égalité !', 'Draw!');
    if (run.winner === 0) return t(`${run.players[0].name} gagne !`, `${run.players[0].name} wins!`);
    if (run.winner === 1) return t(`${fr ? rivalLabel(run.rival, true) : run.players[1].name} gagne !`, `${run.players[1].name} wins!`);
    return t('Partie terminée !', 'Session complete!');
  }

  function familyStat(run: FamilyRun, index: 0 | 1) {
    const player = run.players[index];
    if (run.id === 'x01') return `${player.score}`;
    return `${player.progress}`;
  }

  return (
    <main className="mss-kids">
      <header>
        <button onClick={back} aria-label={t('Retour', 'Back')}>←</button>
        <div><h1>MSS KIDS</h1><small>{t('L’académie des petits champions', 'Little champions academy')}</small></div>
        <div className="mss-kids-header-art"><KidsArt kind="games"/></div>
      </header>
      {error && <p role="alert">{error}</p>}
      <div className="mss-kids-body">
        <aside>
          <h2>{current ? current.nickname : t('Bienvenue !', 'Welcome!')}</h2>
          <p>{t('Chaque essai compte !', 'Every try counts!')}</p>
          {current && <p>{current.sessions} {t('séances', 'sessions')} · {current.hits}/{current.attempts} {t('réussites', 'hits')}</p>}
          {view === 'home' && <button onClick={() => setView('parents')}>⚙ {t('Espace adulte', 'Adult area')}</button>}
        </aside>

        <section>
          {prefs.voice&&voicePrompt&&<button className="mss-kids-voice" onClick={()=>{if(!speakKids(voicePrompt,fr))setError(t('Voix indisponible.','Voice unavailable.'));}}>🔊 {t('Écouter Awena','Listen to Awena')}</button>}
          {view === 'home' && <>
            <h2>{t('Choisis ton joueur', 'Choose your player')}</h2>
            <div className="mss-kids-options">{profiles.map((p) => <button key={p.id} aria-pressed={id === p.id} onClick={() => { setId(p.id); setReady(false); }}>🐣 {p.nickname}</button>)}</div>
            {!profiles.length && <button onClick={() => setView('parents')}>{t('Créer un profil avec un adulte', 'Create a profile with an adult')}</button>}
            {current && <>
              <button onClick={() => setView('progress')}>🏅 {t('Ma progression', 'My progress')}</button>
              <h3>{levels.find((l) => l[0] === current.level)?.[1]}</h3>
              <label className="mss-kids-check"><input type="checkbox" checked={ready} onChange={(e) => setReady(e.target.checked)} />{t('Un adulte supervise et le matériel est adapté.', 'An adult supervises and equipment is age appropriate.')}</label>
              <button disabled={!ready} onClick={() => { sessionId.current=newSessionId(); setSession(start(current.level, current.sessions)); setView('play'); }}>{t('Exercice libre', 'Free exercise')}</button>
              <button disabled={!ready} onClick={() => setView('academy')}>🗺️ {t('Académie', 'Academy')}</button>
              <button disabled={!ready} onClick={() => setView('catalog')}>🎮 {t('Mini-jeux', 'Mini games')}</button>
              <button disabled={!ready || !prefs.family} onClick={() => setView('family')}>🤝 {t('Mode famille', 'Family mode')}</button>
            </>}
          </>}

          {view === 'progress' && current && progress && <>
            <h2>{t('Ma progression', 'My progress')}</h2>
            <strong>⭐ {t('Niveau', 'Level')} {progress.level} · {progress.xp} XP</strong>
            <progress max={100} value={progress.next} aria-label={t('Vers le niveau suivant', 'Towards next level')} />
            <p>{100 - progress.next} XP {t('avant le prochain niveau', 'to next level')}</p>
            <div className="mss-kids-options mss-kids-stats">{[[current.sessions, t('Séances', 'Sessions')], [current.attempts, t('Lancers', 'Throws')], [current.hits, t('Réussites', 'Hits')], [progress.accuracy === null ? '—' : progress.accuracy + '%', t('Réussite', 'Accuracy')], [progress.mastered + '/6', t('Compétences', 'Skills')], [progress.wins, t('Jeux réussis', 'Games won')]].map(([v, l]) => <div key={String(l)}><strong>{v}</strong><small>{l}</small></div>)}</div>
            <button onClick={() => setView('medals')}>🏅 {t('Mes médailles', 'My medals')} · {progress.medals.filter((m) => m.earned).length}/{progress.medals.length}</button>
            <button disabled={!progress.mastered || !prefs.print} onClick={() => setView('diploma')}>📜 {t('Mon diplôme', 'My certificate')}</button>
          </>}

          {view === 'medals' && progress && <>
            <h2>{t('Mes médailles', 'My medals')}</h2>
            <div className="mss-kids-options mss-kids-stats">{progress.medals.map((m) => <div key={m.id}><strong>{m.earned ? m.icon : '🔒'}</strong><small>{fr ? m.fr : m.en}</small><small>{m.earned ? t('Obtenue', 'Earned') : t('À découvrir', 'To discover')}</small></div>)}</div>
          </>}

          {view === 'diploma' && prefs.print && current && progress && progress.mastered > 0 && <>
            <article className="mss-kids-diploma">
              <h2>🏆 {t('Diplôme MSS KIDS', 'MSS KIDS certificate')}</h2>
              <h3>{current.nickname}</h3>
              <p>{t('Bravo pour tes efforts et tes progrès !', 'Congratulations on your effort and progress!')}</p>
              <p>{progress.mastered}/6 {t('compétences maîtrisées', 'skills mastered')}</p>
              <p>{t('Niveau', 'Level')} {progress.level}</p>
            </article>
            <button onClick={() => {
              const w = window.open('', '_blank');
              if (!w) { setError(t('Fenêtre d’impression bloquée.', 'Print window blocked.')); return; }
              const d = w.document; d.title = 'MSS KIDS';
              const a = d.createElement('article');
              a.style.cssText = 'text-align:center;border:6px double #b68b30;padding:60px;font:24px sans-serif';
              for (const line of [t('Diplôme MSS KIDS', 'MSS KIDS certificate'), current.nickname, t('Bravo pour tes efforts et tes progrès !', 'Congratulations on your effort and progress!'), `${progress.mastered}/6 ${t('compétences maîtrisées', 'skills mastered')}`]) {
                const p = d.createElement('p'); p.textContent = line; a.append(p);
              }
              d.body.append(a); w.opener = null; w.print();
            }}>{t('Imprimer / Enregistrer en PDF', 'Print / Save as PDF')}</button>
          </>}

          {view === 'academy' && current && <>
            <h2>{t('Mon aventure', 'My adventure')}</h2>
            <p>{t('Deux missions normales avec au moins 6 réussites sur 9 valident une compétence.', 'Two standard missions with at least 6 hits out of 9 validate a skill.')}</p>
            <div className="mss-kids-options">{MISSIONS.map((m) => {
              const stat = current.academy?.[m.id];
              const open = accessible(m.id, current.level, current.academy);
              return <button key={m.id} disabled={!open} onClick={() => { sessionId.current=newSessionId(); setMission(beginMission(m.id, current.level, current.academy)); setView('mission'); }}>{m.icon} {fr ? m.fr : m.en}<small style={{ display: 'block' }}>{stat?.mastered ? t('Maîtrisé ✓', 'Mastered ✓') : !open ? t('À découvrir', 'To discover') : recommend(current.level, current.academy) === m.id ? t('Conseillé', 'Recommended') : t('Jouer', 'Play')} {stat ? ` · ${stat.best}/9` : ''}</small></button>;
            })}</div>
            {!recommend(current.level, current.academy) && <p>{t('Bravo ! Un adulte peut choisir le niveau suivant dans les profils.', 'Well done! An adult can select the next level in profiles.')}</p>}
          </>}

          {view === 'mission' && mission && <>
            <h2>{fr ? MISSIONS.find((m) => m.id === mission.id)?.fr : MISSIONS.find((m) => m.id === mission.id)?.en}</h2>
            <p>{mission.attempts + 1}/{mission.limit} · ⭐ {mission.hits}/{mission.goal}</p>
            <progress max={mission.limit} value={mission.attempts} />
            <div className="mss-kids-target">{mission.range === 1 ? '🎯' : mission.target}</div>
            <h2>{mission.range === 1 ? t('Touche la cible !', 'Hit the target!') : t('Trouve le numéro ', 'Find number ') + mission.target}</h2>
            <p>{t('Un adulte confirme chaque lancer.', 'An adult confirms each throw.')}</p>
            <div className="mss-kids-options"><button className="hit" onClick={() => submitMission(true)}>✓ {t('Réussi !', 'Hit!')}</button><button onClick={() => submitMission(false)}>↻ {t('Encore !', 'Try again!')}</button></div>
          </>}

          {view === 'missionResult' && mission && <>
            <div className="mss-kids-target">⭐</div>
            <h2>{t('Bravo pour tes efforts !', 'Great effort!')}</h2>
            <p>{mission.hits}/{mission.limit} {t('réussites', 'hits')}</p>
            {!error && current?.academy?.[mission.id]?.mastered && <p>{t('Compétence maîtrisée !', 'Skill mastered!')}</p>}
            <button onClick={() => { setMission(null); setView('academy'); }}>{t('Retour à mon aventure', 'Back to my adventure')}</button>
            <button onClick={() => { setMission(null); setReady(false); setView('home'); }}>{t('Terminer', 'Finish')}</button>
          </>}

          {view === 'catalog' && current && <>
            <h2>{t('Choisis ton mini-jeu', 'Choose your mini game')}</h2>
            <label className="mss-kids-check"><input type="checkbox" checked={colors} onChange={(e) => setColors(e.target.checked)} />{t('Ma cible possède les zones rouge, bleue, jaune et verte.', 'My target has red, blue, yellow and green zones.')}</label>
            <div className="mss-kids-options mss-kids-game-grid">{available(current.level).map((g) => <button key={g.id} onClick={() => { sessionId.current=newSessionId(); setRun(beginGame(g.id, current.level, current.games?.[g.id]?.sessions || 0)); setView('game'); }}><KidsArt kind={g.id}/><strong>{fr ? g.fr : g.en}</strong><small style={{ display: 'block' }}>{current.games?.[g.id]?.wins || 0} {t('missions réussies', 'missions completed')}</small></button>)}</div>
          </>}

          {view === 'game' && run && <>
            <h2>{fr ? GAMES.find((g) => g.id === run.id)?.fr : GAMES.find((g) => g.id === run.id)?.en}</h2>
            <p>{t('Lancer', 'Throw')} {run.attempts + 1}/{run.limit} · {run.hits}/{run.goal}</p>
            <div className="mss-kids-rewards" aria-label={`${run.hits}/${run.goal}`}>{Array.from({ length: run.goal }, (_, i) => <span key={i} style={{ opacity: i < run.hits ? 1 : 0.23 }}>{rewardIcon[run.id]}</span>)}</div>
            <progress max={run.goal} value={run.hits} />
            <h2>{objective(run, fr, colors)}</h2>
            <p>{t('Un adulte confirme chaque lancer.', 'An adult confirms each throw.')}</p>
            <div className="mss-kids-options"><button className="hit" onClick={() => submitGame(true)}>✓ {t('Réussi !', 'Hit!')}</button><button onClick={() => submitGame(false)}>↻ {t('Encore !', 'Try again!')}</button></div>
          </>}

          {view === 'gameResult' && run && <>
            <div className="mss-kids-target">{run.hits >= run.goal ? '🏆' : '⭐'}</div>
            <h2>{run.hits >= run.goal ? t('Mission accomplie !', 'Mission complete!') : t('Bravo pour tes efforts !', 'Great effort!')}</h2>
            <p>{run.hits}/{run.goal} · {run.attempts} {t('lancers', 'throws')}</p>
            <button onClick={() => { setRun(null); setView('catalog'); }}>{t('Autres mini-jeux', 'Other mini games')}</button>
            <button onClick={() => { setRun(null); setReady(false); setView('home'); }}>{t('Terminer', 'Finish')}</button>
          </>}

          {view === 'family' && current && <>
            <h2>{t('Mode famille', 'Family mode')}</h2>
            <p>{t('Des parties adaptées pour jouer avec un adulte, un autre enfant ou un bot junior.', 'Adapted matches to play with an adult, another child or a junior bot.')}</p>
            <div className="mss-kids-options mss-kids-rivals">
              {(['adult', 'child', 'bot'] as RivalKind[]).map((option) => <button key={option} aria-pressed={rival === option} onClick={() => setRival(option)}>{option === 'adult' ? '🧑' : option === 'child' ? '🧒' : '🤖'} {rivalLabel(option, fr)}</button>)}
            </div>
            <div className="mss-kids-options">{FAMILY_GAMES.map((game) => <button key={game.id} onClick={() => { sessionId.current=newSessionId(); setFamilyRun(beginFamily(game.id, current.level, rival, current.nickname)); setView('familyPlay'); }}>{game.icon} {fr ? game.fr : game.en}<small style={{ display: 'block' }}>{game.id === 'race' ? t('Handicap intelligent', 'Smart handicap') : game.id === 'x01' ? t('Version simplifiée', 'Simplified version') : t('Jouer ensemble', 'Play together')}</small></button>)}</div>
          </>}

          {view === 'familyPlay' && familyRun && current && <>
            <h2>{fr ? FAMILY_GAMES.find((g) => g.id === familyRun.id)?.fr : FAMILY_GAMES.find((g) => g.id === familyRun.id)?.en}</h2>
            <p>{familyObjective(familyRun, fr)}</p>
            <div className="mss-kids-family-board">
              {familyRun.players.map((player, index) => <div key={index} className={`mss-kids-family-card ${familyRun.turn === index ? 'is-active' : ''}`}>
                <strong>{index === 0 ? player.name : rivalLabel(familyRun.rival, fr)}</strong>
                <small>{index === 0 ? t('Junior', 'Junior') : familyRun.rival === 'bot' ? t('Bot Junior', 'Junior bot') : rivalLabel(familyRun.rival, fr)}</small>
                <div className="mss-kids-family-score">{familyStat(familyRun, index as 0 | 1)}</div>
                <small>{familyRun.id === 'x01' ? t('points restants', 'points left') : familyRun.id === 'race' ? t('étapes (bonus inclus)', 'steps (bonus included)') : t('réussites', 'hits')}</small>
              </div>)}
            </div>
            {familyRun.id === 'coop' && <p>{t('Objectif commun', 'Shared goal')} : {familyRun.players[0].progress + familyRun.players[1].progress}/{familyRun.teamGoal}</p>}
            {familyRun.rival === 'bot' && familyRun.turn === 1 ? (
              <button className="hit" onClick={runBotTurn}>🤖 {t('Faire jouer le bot', 'Let the bot play')}</button>
            ) : (
              <>
                <p>{t('Au tour de', 'Turn for')} {familyRun.turn === 0 ? current.nickname : rivalLabel(familyRun.rival, fr)}</p>
                <div className="mss-kids-options"><button className="hit" onClick={() => submitFamily(true)}>✓ {t('Réussi !', 'Hit!')}</button><button onClick={() => submitFamily(false)}>↻ {t('Encore !', 'Try again!')}</button></div>
              </>
            )}
          </>}

          {view === 'familyResult' && familyRun && <>
            <div className="mss-kids-target">{familyRun.winner === 'team' || familyRun.winner === 0 ? '🏆' : familyRun.winner === 'draw' ? '🤝' : '⭐'}</div>
            <h2>{familyWinnerLabel(familyRun)}</h2>
            <div className="mss-kids-family-board">
              {familyRun.players.map((player, index) => <div key={index} className="mss-kids-family-card"><strong>{index === 0 ? player.name : rivalLabel(familyRun.rival, fr)}</strong><div className="mss-kids-family-score">{familyStat(familyRun, index as 0 | 1)}</div><small>{familyRun.id === 'x01' ? t('score final', 'final score') : familyRun.id === 'race' ? t('étapes (bonus inclus)', 'steps (bonus included)') : t('réussites', 'hits')}</small></div>)}
            </div>
            <button onClick={() => { setFamilyRun(null); setView('family'); }}>{t('Autres parties famille', 'Other family matches')}</button>
            <button onClick={() => { setFamilyRun(null); setReady(false); setView('home'); }}>{t('Terminer', 'Finish')}</button>
          </>}

          {view==='parents'&&(!unlocked||changePin)&&<>
            <h2>🔒 {t('Espace adulte','Adult area')}</h2>
            <p>{!stored||changePin?t('Un adulte choisit un code local de 4 à 8 chiffres. Conservez-le.','An adult chooses a local 4–8 digit PIN. Keep it safe.'):t('Saisir le code adulte.','Enter the adult PIN.')}</p>
            <label>{t('Code','PIN')}<input type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,''))}/></label>
            {(!stored||changePin)&&<label>{t('Confirmer le code','Confirm PIN')}<input type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={confirmPin} onChange={e=>setConfirmPin(e.target.value.replace(/\D/g,''))}/></label>}
            <button disabled={busy||blockedUntil>Date.now()||!validPin(pin)} onClick={access}>{!stored||changePin?t('Enregistrer','Save'):t('Déverrouiller','Unlock')}</button>
            {changePin&&<button onClick={()=>{setChangePin(false);setPin('');setConfirmPin('');}}>{t('Annuler','Cancel')}</button>}
            {blockedUntil>Date.now()&&<p role="status">{t('Patientez 30 secondes avant de réessayer.','Wait 30 seconds before trying again.')}</p>}
            <p>{t('Protection locale uniquement, pas un contrôle parental système.','Local lock only, not system parental controls.')}</p>
          </>}
          {view === 'parents' && unlocked && !changePin && <>
            <h2>{t('Réglages Junior','Junior settings')}</h2>
            <label className="mss-kids-check"><input type="checkbox" checked={prefs.voice} onChange={e=>preferences({...prefs,voice:e.target.checked})}/>{t('Voix Awena','Awena voice')}</label>
            <label className="mss-kids-check"><input type="checkbox" checked={prefs.family} onChange={e=>preferences({...prefs,family:e.target.checked})}/>{t('Mode famille autorisé','Allow family mode')}</label>
            <label className="mss-kids-check"><input type="checkbox" checked={prefs.print} onChange={e=>preferences({...prefs,print:e.target.checked})}/>{t('Impression des diplômes autorisée','Allow certificate printing')}</label>
            <button onClick={()=>{setChangePin(true);setPin('');setConfirmPin('');}}>{t('Modifier le code','Change PIN')}</button>
            <h2>{t('Compte adulte','Adult account')}</h2>
            {readOwner(localStorage).kind==='bound'?<p>{t('Profils rattachés au compte adulte connecté. Données locales uniquement.','Profiles linked to the signed-in adult account. Local data only.')}</p>:<><p>{t('Le rattachement associe tous les profils Junior de cet appareil au compte adulte connecté. Aucun transfert vers le cloud.','Linking associates all Junior profiles on this device with the signed-in adult account. No cloud transfer.')}</p><button disabled={!account} onClick={()=>{if(!unlocked||!account||!window.confirm(t('Associer tous les profils Junior locaux à ce compte ? Le compte sera nécessaire pour accéder à MSS KIDS sur cet appareil.','Link all local Junior profiles to this account? This account will be required to access MSS KIDS on this device.')))return;try{bindOwner(localStorage,account,true);onBound();}catch{setError(t('Rattachement impossible.','Linking failed.'));}}}>{t('Rattacher au compte connecté','Link to signed-in account')}</button></>}
            <h2>{t('Sauvegarde Junior','Junior backup')}</h2>
            <p>{t('Fichier privé : profils et progression uniquement. Le code adulte et les réglages de cet appareil restent inchangés.','Private file: profiles and progress only. Device PIN and settings remain unchanged.')}</p>
            <button onClick={downloadJunior}>{t('Exporter les profils Junior','Export Junior profiles')}</button>
            <label>{t('Restaurer un fichier Junior','Restore Junior backup')}<input type="file" accept=".json,application/json" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void restoreJunior(file);}} /></label>
            <button onClick={lock}>{t('Verrouiller','Lock')}</button>
            <h2>{t('Profils Junior locaux', 'Local junior profiles')}</h2>
            <p>{t('Utiliser une cible velcro ou un matériel adapté à l’âge, sous surveillance. Ne jamais viser une personne.', 'Use a hook-and-loop target or age-appropriate equipment under supervision. Never aim at people.')}</p>
            <label>{t('Surnom uniquement', 'Nickname only')}<input maxLength={24} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label>{t('Niveau', 'Level')}<select value={level} onChange={(e) => setLevel(e.target.value as Level)}>{levels.map((l) => <option key={l[0]} value={l[0]}>{l[2]} {l[1]}</option>)}</select></label>
            <button disabled={!name.trim()} onClick={create}>{t('Créer', 'Create')}</button>
            {profiles.map((p) => <div className="mss-kids-profile" key={p.id}><strong>{p.nickname}</strong><select aria-label={t('Niveau', 'Level')} value={p.level} onChange={(e) => persist(profiles.map((x) => x.id === p.id ? { ...x, level: e.target.value as Level } : x))}>{levels.map((l) => <option key={l[0]} value={l[0]}>{l[1]}</option>)}</select><button onClick={() => { if (window.confirm(t('Supprimer ce profil et ses résultats ?', 'Delete this profile and its results?'))) { if (persist(profiles.filter((x) => x.id !== p.id)) && id === p.id) setId(''); } }}>{t('Supprimer', 'Delete')}</button></div>)}
          </>}

          {view === 'play' && session && <>
            <p>{session.attempts + 1}/{session.limit} · ⭐ {session.hits}</p>
            <div className="mss-kids-target" aria-hidden="true">{session.level === 'discovery' ? '🎯' : session.target}</div>
            <h2>{session.level === 'discovery' ? t('Touche la cible !', 'Hit the target!') : session.level === 'numbers' ? t('Trouve le numéro ', 'Find number ') + session.target : t('Touche le secteur ', 'Hit sector ') + session.target}</h2>
            <p>{t('Un adulte confirme chaque lancer.', 'An adult confirms each throw.')}</p>
            <div className="mss-kids-options"><button className="hit" onClick={() => submit(true)}>✓ {t('Réussi !', 'Hit!')}</button><button onClick={() => submit(false)}>↻ {t('Encore !', 'Try again!')}</button></div>
          </>}

          {view === 'result' && session && <>
            <div className="mss-kids-target">🏅</div>
            <h2>{t('Bravo pour tes efforts !', 'Great effort!')}</h2>
            <p>{session.hits}/{session.attempts} {t('réussites', 'hits')}</p>
            <button onClick={() => { setReady(false); setView('home'); setSession(null); }}>{t('Terminer', 'Finish')}</button>
          </>}
        </section>
      </div>
    </main>
  );
}
