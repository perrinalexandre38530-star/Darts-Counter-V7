import React from "react";
import NativeStartOrderConfig, {type NativeStartOrderMode} from "../components/NativeStartOrderConfig";
import { gameStorage } from "../lib/gameSlotStorage";
import { quickPartyAvatar } from "../lib/quickPartyAvatars";
import DartsQuickHeader, { DartsQuickIntro } from "../components/DartsQuickHeader";
import { SIMPLE_ROUND_VARIANTS } from "../lib/simpleRounds/variants";
import { MssQuickPlayers, MssQuickPanel, MssQuickChoices, MssQuickRecap, MssQuickStart } from "../components/config/MssQuickClassicControls";

type ModeId = "count_up" | "happy_mille" | "game_170" | "enculette";
export default function QuickSimpleRoundsConfig({ modeId, onBack, onStart }: {
  modeId: ModeId; onBack: () => void; onStart: (params: any) => void;
}) {
  const spec = SIMPLE_ROUND_VARIANTS[modeId]!;
  const race = modeId==="game_170"||modeId==="happy_mille";
  const storageKey = "dc_modecfg_"+modeId+"_quick";
  const [saved] = React.useState(()=>{if(!race)return {};try{return JSON.parse(gameStorage.getItem(storageKey)||"{}")||{};}catch{return {};}});
  const [sessionId] = React.useState(() => `quick-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`);
  const [count, setCount] = React.useState(spec.playersOptions.includes(saved.count)?saved.count:spec.defaults.players);
  const [names, setNames] = React.useState(Array.from({ length: 12 }, (_, i) => `J${i + 1}`));
  const [rounds, setRounds] = React.useState(spec.roundsOptions.includes(saved.rounds)?saved.rounds:spec.defaults.rounds);
  const [objective, setObjective] = React.useState(spec.objectiveOptions.includes(saved.objective)?saved.objective:spec.defaults.objective);
  const [matchTimerSec,setMatchTimerSec] = React.useState<number>([0,300,600,900,1200,1800,2700,3600].includes(saved.matchTimerSec)?saved.matchTimerSec:0);
  const [turnTimerSec,setTurnTimerSec] = React.useState<number>([0,30,45,60,90].includes(saved.turnTimerSec)?saved.turnTimerSec:0);
  const [order,setOrder] = React.useState<NativeStartOrderMode>("alternate");
  React.useEffect(()=>{if(race)try{gameStorage.setItem(storageKey,JSON.stringify({count,rounds,objective,matchTimerSec,turnTimerSec}));}catch{}},[race,storageKey,count,rounds,objective,matchTimerSec,turnTimerSec]);
  const choices = spec.playersOptions.map(Number);
  const launch = () => {
    const players = names.slice(0, count).map((name, index) => ({
      id: `${sessionId}-p${index + 1}`, temporaryPlayerId: `${sessionId}-p${index + 1}`,
      name: name.trim() || `J${index + 1}`, profileId: null, isTemporary: true, isBot: false,
      avatarDataUrl: quickPartyAvatar(index, sessionId, name), avatarUrl: quickPartyAvatar(index, sessionId, name),
    }));
    if(race&&order==="random") for(let i=players.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[players[i],players[j]]=[players[j]!,players[i]!];}
    onStart({ config: { players: race?players:count, ...(race?{playersCount:count,matchTimerSec,turnTimerSec,startOrderMode:order, mode:modeId}:{}), humansCount: count, botsEnabled: false, botLevel: "normal",
      rounds, objective, quickParty: true, partyMode: "quick", temporaryParticipants: true, profileStatsDeferred: true },
      players, quickParty: true, partyMode: "quick", temporaryParticipants: true, profileStatsDeferred: true });
  };
  return <div className="screen x01-config-v3-screen msc-mode-config" style={{ minHeight: "100dvh", color: "white", background: "#050710", padding: "0 12px 100px" }}>
    <DartsQuickHeader modeId={modeId} title={spec.title} onBack={onBack} />
    <main style={{ maxWidth: 760, margin: "auto", display: "grid", gap: 14 }}>
      <DartsQuickIntro title={spec.title} />
      <MssQuickPlayers count={count} choices={choices} onCount={setCount} names={names} onNames={setNames} sessionId={sessionId} />
      <MssQuickPanel title={`Règles · ${spec.title}`}>
        <MssQuickChoices label={race?"Rounds (volées par joueur)":"Manches"} options={spec.roundsOptions.map(Number).map(n => ({ value: n, label: String(n) }))} value={rounds} onChange={setRounds} compact />
        {modeId==="game_170"?<strong>170 exact = 1 réussite</strong>:<MssQuickChoices label="Objectif" options={spec.objectiveOptions.map(Number).map(n => ({ value: n, label: n === 0 ? "SANS OBJECTIF" : String(n) }))} value={objective} onChange={setObjective} compact />}
        {race&&<><MssQuickChoices label="Chrono match" options={[0,300,600,900,1200,1800,2700,3600].map(value=>({value,label:value?value/60+" min":"OFF"}))} value={matchTimerSec} onChange={setMatchTimerSec} compact/>{matchTimerSec>0&&<small>Meilleur score au chrono. Égalité : mort subite par tours complets entre les leaders.</small>}<MssQuickChoices label="Chrono volée (alerte uniquement)" options={[0,30,45,60,90].map(value=>({value,label:value?value+" s":"OFF"}))} value={turnTimerSec} onChange={setTurnTimerSec} compact/><NativeStartOrderConfig initialMode={order} onModeChange={setOrder}/></>}
      </MssQuickPanel>
      <MssQuickRecap entries={[["Participants", count], ["Manches", rounds], ["Objectif", objective || "Sans objectif"]]} />
      <MssQuickStart onClick={launch} />
    </main>
  </div>;
}
