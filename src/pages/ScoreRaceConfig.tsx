import * as React from "react";
import {assignRaceTeams} from "../lib/scoreRace/engine";
import Checkout170Controls from "../components/config/Checkout170Controls";
import {checkoutOptions,type Checkout170Options} from "../lib/scoreRace/checkout170";
import ScoreRaceFormatControls from "../components/config/ScoreRaceFormatControls";
import { normalizeRaceFormat, raceFormatLabel, type RaceFormat } from "../lib/scoreRace/engine";
import BackDot from "../components/BackDot";
import InfoDot from "../components/InfoDot";
import PageHeader from "../components/PageHeader";
import PlayerPagedSelector from "../components/PlayerPagedSelector";
import BotPagedSelector from "../components/BotPagedSelector";
import ProfileAvatar from "../components/ProfileAvatar";
import NativeStartOrderConfig, { type NativeStartOrderMode } from "../components/NativeStartOrderConfig";
import DartsRelatedModesPanel from "../components/DartsRelatedModesPanel";
import { dartsFamilyGameNavigation } from "../games/dartsGameFamilies";
import { useTheme } from "../contexts/ThemeContext";
import { loadBotPlayers, isBotLike } from "../lib/bots";
import { gameStorage } from "../lib/gameSlotStorage";
import { SIMPLE_ROUND_VARIANTS } from "../lib/simpleRounds/variants";
import { MssClassicConfigFlow, MssClassicOverview, MssClassicRecap, type ClassicConfigView } from "../components/config/MssClassicConfigFlow";
import { MssQuickChoices, MssQuickPanel, MssQuickStart } from "../components/config/MssQuickClassicControls";
import type { RaceMode } from "../lib/scoreRace/engine";

const steps = ["Awena","Participants","Bots IA","Règles","Récapitulatif"];
export default function ScoreRaceConfig({mode, store, setTab, params}: {mode:RaceMode;store?:any;setTab:(tab:string,params?:any)=>void;params?:any}) {
  const spec = SIMPLE_ROUND_VARIANTS[mode]!;
  const { theme } = useTheme();
  const accent = theme?.primary || "#f6c256";
  const storageKey = "dc_modecfg_"+mode;
  const [initial] = React.useState(() => {
    let saved:any = {};
    try { saved = JSON.parse(gameStorage.getItem(storageKey)||"{}"); } catch {}
    return {...spec.defaults,...saved,...params?.config};
  });
  const [view,setView] = React.useState<ClassicConfigView>("guided");
  const [step,setStep] = React.useState(0);
  const [help,setHelp] = React.useState(false);
  const [ids,setIds] = React.useState<string[]>(() => Array.isArray(initial.selectedIds) ? [...new Set<string>(initial.selectedIds.map(String))].slice(0,4) : []);
  const [rounds,setRounds] = React.useState<number>(spec.roundsOptions.includes(initial.rounds) ? initial.rounds : spec.defaults.rounds);
  const [objective,setObjective] = React.useState<number>(spec.objectiveOptions.includes(initial.objective) ? initial.objective : spec.defaults.objective);
  const [teamsEnabled,setTeamsEnabled]=React.useState<boolean>(initial.teamsEnabled===true);
  const [pairing,setPairing]=React.useState<number>([0,1,2].includes(initial.pairing)?initial.pairing:0);
  const [variant170,setVariant170]=React.useState<"exact"|"checkout">(initial.variant170==="checkout"?"checkout":"exact");
  const [checkout170,setCheckout170]=React.useState<Checkout170Options>(()=>checkoutOptions(initial.checkout170));
  const checkout=mode==="game_170"&&variant170==="checkout";
  const [format,setFormat]=React.useState<RaceFormat>(()=>normalizeRaceFormat(initial.format));
  const [matchTimerSec,setMatchTimerSec] = React.useState<number>([0,300,600,900,1200,1800,2700,3600].includes(initial.matchTimerSec)?initial.matchTimerSec:0);
  const [turnTimerSec,setTurnTimerSec] = React.useState<number>([0,30,45,60,90].includes(initial.turnTimerSec)?initial.turnTimerSec:0);
  const [order,setOrder] = React.useState<NativeStartOrderMode>(["manual","bull","random","alternate"].includes(initial.startOrderMode) ? initial.startOrderMode : "alternate");
  const humans = (Array.isArray(store?.profiles) ? store.profiles : []).filter((p:any)=>!isBotLike(p));
  const [bots] = React.useState(()=>{try{return loadBotPlayers();}catch{return [];}});
  const all = [...humans,...bots.map((b:any)=>({...b,isBot:true}))];
  const selected = ids.map(id=>all.find((p:any)=>String(p.id)===id)).filter(Boolean);
  const ready = (!teamsEnabled||selected.length===4) && selected.length >= 2 && selected.length <= 4 && selected.some((p:any)=>!isBotLike(p));
  const visible = (s:number) => view==="complete" || s===step;
  const toggle = (id:string) => setIds(prev=>prev.includes(id)?prev.filter(x=>x!==id):prev.length<4?[...prev,id]:prev);
  React.useEffect(()=>{
    try { gameStorage.setItem(storageKey,JSON.stringify({selectedIds:ids,rounds,objective,variant170,checkout170,format,matchTimerSec,turnTimerSec,teamsEnabled,pairing,startOrderMode:order})); } catch {}
  },[storageKey,ids,rounds,objective,variant170,checkout170,format,matchTimerSec,turnTimerSec,teamsEnabled,pairing,order]);
  const start = () => {
    if (!ready) return;
    let players = selected.map((p:any)=>({id:String(p.id),name:String(p.name||"Joueur"),avatarDataUrl:p.avatarDataUrl||p.avatarUrl||p.avatar||null,isBot:isBotLike(p),botLevel:p.botLevel||p.level||"normal",profileId:isBotLike(p)?null:String(p.id)}));
    players=assignRaceTeams(players,teamsEnabled,pairing);
    if(!checkout&&order==="random") for(let i=players.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[players[i],players[j]]=[players[j]!,players[i]!];}
    if(checkout)window.dispatchEvent(new CustomEvent("mss:start-order-changed",{detail:{mode:"bull",touched:false}}));
    const config={players,selectedIds:players.map(p=>p.id),playersCount:players.length,humansCount:players.filter(p=>!p.isBot).length,botsEnabled:players.some(p=>p.isBot),rounds,objective,variant170,teamsEnabled,pairing,checkout170:{...checkout170,teamsEnabled},format,matchTimerSec:checkout?0:matchTimerSec,turnTimerSec,startOrderMode:checkout?"bull":order,partyMode:"arcade",quickParty:false,mode};
    setTab(mode+"_play",{config,players,startOrderMode:checkout?"bull":order});
  };
  return <div className="page msc-mode-config" style={{paddingBottom:105,color:"#fff"}}>
    <PageHeader difficultyGameId={mode==="game_170"?"v170":mode} title={spec.title} tickerSrc={spec.tickerSrc} left={<BackDot onClick={()=>setTab(mode+"_config")}/>} right={<InfoDot title={spec.infoTitle} content={spec.infoText}/>}/>
    <main style={{maxWidth:760,margin:"auto",padding:"12px",display:"grid",gap:12}}>
      <MssClassicConfigFlow title={spec.title} steps={steps} step={step} view={view} accent={accent} summary={selected.length+" / 4 participants"} onStep={setStep} onView={setView} onHelp={()=>setHelp(v=>!v)}/>
      {visible(0)&&<><MssClassicOverview title={spec.title+" · AWENA VOUS EXPLIQUE"} description={spec.infoText} accent={accent} onHelp={()=>setHelp(v=>!v)}/><DartsRelatedModesPanel gameId={mode==="game_170"?"v170":mode} compact onOpenGame={id=>{const target=dartsFamilyGameNavigation(id);if(target)setTab(target.tab,target.params);}}/></>}
      {help&&<MssQuickPanel title="Règles du jeu">{spec.infoText} Trois fléchettes par volée. En BO1 sans sets, égalité possible. En série, prolongation entre les leaders.</MssQuickPanel>}
      {visible(1)&&<MssQuickPanel title="Profils locaux"><MssQuickChoices label="Format des participants" options={[{value:0,label:"INDIVIDUEL"},{value:1,label:"DOUBLES · 2 VS 2"}]} value={teamsEnabled?1:0} onChange={v=>{setTeamsEnabled(v===1);}}/>{teamsEnabled&&<><MssQuickChoices label="Composition des équipes" options={[{value:0,label:"J1 + J2 / J3 + J4"},{value:1,label:"J1 + J3 / J2 + J4"},{value:2,label:"J1 + J4 / J2 + J3"}]} value={pairing} onChange={setPairing}/><small>Deux équipes de deux. Score commun, statistiques individuelles.</small></>}<PlayerPagedSelector usageMode={mode} profiles={humans} selectedIds={ids} onToggle={toggle} maxSelection={4} accent={accent} pageSize={9} modalTitle={"Joueurs "+spec.title} showSelectedSummary={true}/>{!humans.length&&<p>Aucun profil local. Utilisez Partie rapide ou créez un profil.</p>}</MssQuickPanel>}
      {visible(2)&&<MssQuickPanel title="Bots IA"><BotPagedSelector bots={bots} selectedIds={ids} onToggle={toggle} maxSelection={4} accent={accent} label="BOTS IA" showCheckbox={false} showSelectedSummary={false}/><small>2 à 4 participants, dont au moins un joueur humain.</small></MssQuickPanel>}
      {(visible(1)||visible(2)||visible(4))&&<MssQuickPanel title={"Participants sélectionnés · "+selected.length+"/4"}><div style={{display:"flex",gap:10,flexWrap:"wrap"}}>{selected.map((p:any,i:number)=><button type="button" key={p.id} onClick={()=>toggle(String(p.id))} style={{background:"#101724",color:"#fff",border:"1px solid "+accent+"55",borderRadius:14,padding:7,display:"grid",justifyItems:"center",gap:5,maxWidth:110}}><ProfileAvatar profile={p} size={48} showStars={false}/><b style={{fontSize:12,overflowWrap:"anywhere"}}>{i+1}. {p.name}</b><small>{isBotLike(p)?"BOT IA":"Retirer"}</small></button>)}</div></MssQuickPanel>}
      {visible(3)&&<MssQuickPanel title="Règles">{mode==="game_170"&&<MssQuickChoices label="Variante 170" options={[{value:"exact" as const,label:"170 EN 3 FLÉCHETTES"},{value:"checkout" as const,label:"170 À FERMER (DO)"}]} value={variant170} onChange={setVariant170}/>} {checkout?<Checkout170Controls value={checkout170} onChange={setCheckout170}/>:<><MssQuickChoices label="Rounds (volées par joueur)" options={spec.roundsOptions.map(value=>({value,label:String(value)}))} value={rounds} onChange={setRounds} compact/>{mode==="happy_mille"?<MssQuickChoices label="Objectif" options={spec.objectiveOptions.map(value=>({value,label:value?String(value):"LIBRE"}))} value={objective} onChange={setObjective} compact/>:<p style={{margin:0,color:accent,fontWeight:900}}>170 exact = 1 réussite</p>}<ScoreRaceFormatControls value={format} onChange={setFormat}/><MssQuickChoices label="Chrono match" options={[0,300,600,900,1200,1800,2700,3600].map(value=>({value,label:value?value/60+" min":"OFF"}))} value={matchTimerSec} onChange={setMatchTimerSec} compact/>{matchTimerSec>0&&<small>Au chrono : sets, legs du set, puis meilleur score de la manche. Égalité : mort subite par tours complets entre les leaders.</small>}<MssQuickChoices label="Chrono volée (alerte uniquement)" options={[0,30,45,60,90].map(value=>({value,label:value?value+" s":"OFF"}))} value={turnTimerSec} onChange={setTurnTimerSec} compact/><NativeStartOrderConfig initialMode={order} onModeChange={setOrder}/></>}{checkout&&<MssQuickChoices label="Chrono volée (alerte uniquement)" options={[0,30,45,60,90].map(value=>({value,label:value?value+" s":"OFF"}))} value={turnTimerSec} onChange={setTurnTimerSec} compact/>}</MssQuickPanel>}
      {visible(4)&&<><MssClassicRecap ready={ready} accent={accent} entries={[["Jeu",spec.title],["Participants",teamsEnabled?"2 équipes · "+selected.length+" joueurs":selected.length],["Format",checkout?"170 À FERMER · DO":raceFormatLabel(format)],["Rounds par leg",checkout?"Illimités":rounds],["Chrono volée",turnTimerSec?turnTimerSec+" s":"OFF"],["Objectif",checkout?checkout170.target+" fermetures":mode==="game_170"?"170 exact":objective||"Libre"],["Ordre",checkout?"À la bull":order==="bull"?"À la bull":order==="manual"?"Manuel":order==="random"?"Aléatoire":"Alterné"]]}/>{ready?<MssQuickStart onClick={start}/>:<p style={{color:"#ffb2b2"}}>Sélectionnez 2 à 4 participants, avec au moins un profil humain.</p>}</>}
    </main>
  </div>;
}
