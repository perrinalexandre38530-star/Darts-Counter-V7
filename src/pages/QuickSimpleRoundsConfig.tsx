import * as React from "react";
import {assignRaceTeams} from "../lib/scoreRace/engine";
import Checkout170Controls from "../components/config/Checkout170Controls";
import {checkoutOptions,type Checkout170Options} from "../lib/scoreRace/checkout170";
import ScoreRaceFormatControls from "../components/config/ScoreRaceFormatControls";
import { normalizeRaceFormat, raceFormatLabel, type RaceFormat } from "../lib/scoreRace/engine";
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
  const [teamsEnabled,setTeamsEnabled]=React.useState<boolean>(saved.teamsEnabled===true&&race&&count===4);
  const [pairing,setPairing]=React.useState<number>([0,1,2].includes(saved.pairing)?saved.pairing:0);
  const [variant170,setVariant170]=React.useState<"exact"|"checkout">(saved.variant170==="checkout"?"checkout":"exact");
  const [checkout170,setCheckout170]=React.useState<Checkout170Options>(()=>checkoutOptions(saved.checkout170));
  const checkout=modeId==="game_170"&&variant170==="checkout";
  const [format,setFormat]=React.useState<RaceFormat>(()=>normalizeRaceFormat(saved.format));
  const [matchTimerSec,setMatchTimerSec] = React.useState<number>([0,300,600,900,1200,1800,2700,3600].includes(saved.matchTimerSec)?saved.matchTimerSec:0);
  const [turnTimerSec,setTurnTimerSec] = React.useState<number>([0,30,45,60,90].includes(saved.turnTimerSec)?saved.turnTimerSec:0);
  const [order,setOrder] = React.useState<NativeStartOrderMode>("alternate");
  React.useEffect(()=>{if(race)try{gameStorage.setItem(storageKey,JSON.stringify({count,rounds,objective,variant170,checkout170,format,matchTimerSec,turnTimerSec,teamsEnabled,pairing}));}catch{}},[race,storageKey,count,rounds,objective,variant170,checkout170,format,matchTimerSec,turnTimerSec,teamsEnabled,pairing]);
  const choices = spec.playersOptions.map(Number);
  const launch = () => {
    let players = names.slice(0, count).map((name, index) => ({
      id: `${sessionId}-p${index + 1}`, temporaryPlayerId: `${sessionId}-p${index + 1}`,
      name: name.trim() || `J${index + 1}`, profileId: null, isTemporary: true, isBot: false,
      avatarDataUrl: quickPartyAvatar(index, sessionId, name), avatarUrl: quickPartyAvatar(index, sessionId, name),
    }));
    players=assignRaceTeams(players,teamsEnabled,pairing);
    if(race&&!checkout&&order==="random") for(let i=players.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[players[i],players[j]]=[players[j]!,players[i]!];}
    if(checkout)window.dispatchEvent(new CustomEvent("mss:start-order-changed",{detail:{mode:"bull",touched:false}}));
    onStart({ config: { players: race?players:count, ...(race?{playersCount:count,variant170,teamsEnabled,pairing,checkout170:{...checkout170,teamsEnabled},format,matchTimerSec:checkout?0:matchTimerSec,turnTimerSec,startOrderMode:checkout?"bull":order, mode:modeId}:{}), humansCount: count, botsEnabled: false, botLevel: "normal",
      rounds, objective, quickParty: true, partyMode: "quick", temporaryParticipants: true, profileStatsDeferred: true },
      players, quickParty: true, partyMode: "quick", temporaryParticipants: true, profileStatsDeferred: true });
  };
  return <div className="screen x01-config-v3-screen msc-mode-config" style={{ minHeight: "100dvh", color: "white", background: "#050710", padding: "0 12px 100px" }}>
    <DartsQuickHeader modeId={modeId} title={spec.title} onBack={onBack} />
    <main style={{ maxWidth: 760, margin: "auto", display: "grid", gap: 14 }}>
      <DartsQuickIntro title={spec.title} />
      {race&&<MssQuickPanel title="Participants"><MssQuickChoices label="Format des participants" options={[{value:0,label:"INDIVIDUEL"},{value:1,label:"DOUBLES · 2 VS 2"}]} value={teamsEnabled?1:0} onChange={v=>{setTeamsEnabled(v===1);if(v===1)setCount(4);}}/>{teamsEnabled&&<><MssQuickChoices label="Composition des équipes" options={[{value:0,label:"J1 + J2 / J3 + J4"},{value:1,label:"J1 + J3 / J2 + J4"},{value:2,label:"J1 + J4 / J2 + J3"}]} value={pairing} onChange={setPairing}/><small>Deux équipes de deux. Score commun, statistiques individuelles.</small></>}</MssQuickPanel>}
      <MssQuickPlayers count={count} choices={teamsEnabled?[4]:choices} onCount={setCount} names={names} onNames={setNames} sessionId={sessionId} />
      <MssQuickPanel title={`Règles · ${spec.title}`}>
        {modeId==="game_170"&&<MssQuickChoices label="Variante 170" options={[{value:"exact" as const,label:"170 EN 3 FLÉCHETTES"},{value:"checkout" as const,label:"170 À FERMER (DO)"}]} value={variant170} onChange={setVariant170}/>}
        {checkout?<Checkout170Controls value={checkout170} onChange={setCheckout170}/>:<><MssQuickChoices label={race?"Rounds (volées par joueur)":"Manches"} options={spec.roundsOptions.map(Number).map(n => ({ value: n, label: String(n) }))} value={rounds} onChange={setRounds} compact />
        {modeId==="game_170"?<strong>170 exact = 1 réussite</strong>:<MssQuickChoices label="Objectif" options={spec.objectiveOptions.map(Number).map(n => ({ value: n, label: n === 0 ? "SANS OBJECTIF" : String(n) }))} value={objective} onChange={setObjective} compact />}
        {race&&<><ScoreRaceFormatControls value={format} onChange={setFormat}/><MssQuickChoices label="Chrono match" options={[0,300,600,900,1200,1800,2700,3600].map(value=>({value,label:value?value/60+" min":"OFF"}))} value={matchTimerSec} onChange={setMatchTimerSec} compact/>{matchTimerSec>0&&<small>Au chrono : sets, legs du set, puis meilleur score de la manche. Égalité : mort subite par tours complets entre les leaders.</small>}<MssQuickChoices label="Chrono volée (alerte uniquement)" options={[0,30,45,60,90].map(value=>({value,label:value?value+" s":"OFF"}))} value={turnTimerSec} onChange={setTurnTimerSec} compact/><NativeStartOrderConfig initialMode={order} onModeChange={setOrder}/></>}</>}
        {checkout&&<MssQuickChoices label="Chrono volée (alerte uniquement)" options={[0,30,45,60,90].map(value=>({value,label:value?value+" s":"OFF"}))} value={turnTimerSec} onChange={setTurnTimerSec} compact/>}
      </MssQuickPanel>
      <MssQuickRecap entries={[["Participants", count], ...(checkout?[["170 à fermer",checkout170.target] as [string,number],["Finition","DOUBLE OUT"] as [string,string],["Après fermeture",checkout170.carry?"Continuer":"Tour suivant"] as [string,string]]:[["Manches",rounds] as [string,number],...(race?[["Format",raceFormatLabel(format)] as [string,string]]:[]),["Objectif",objective||"Sans objectif"] as [string,string|number]])]} />
      <MssQuickStart onClick={launch} />
    </main>
  </div>;
}
