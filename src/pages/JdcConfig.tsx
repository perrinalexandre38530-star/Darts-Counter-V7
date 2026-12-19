import * as React from "react";
import { useLang } from "../contexts/LangContext";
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
import { localizedRoundVariant } from "../lib/simpleRounds/variants";
import { MssClassicConfigFlow, MssClassicOverview, MssClassicRecap, type ClassicConfigView } from "../components/config/MssClassicConfigFlow";
import { MssQuickChoices, MssQuickPanel, MssQuickStart } from "../components/config/MssQuickClassicControls";
import type { RaceMode } from "../lib/scoreRace/jdcEngine";

import { assignJdcTeams, jdcFormatValid, type JdcFormat } from "../lib/scoreRace/jdc";

const steps = ["Awena","Participants","Bots IA","Règles","Récapitulatif"];
function JdcConfigBody({mode, store, setTab, params}: {mode:RaceMode;store?:any;setTab:(tab:string,params?:any)=>void;params?:any}) {
  const {lang}=useLang();
  const spec=localizedRoundVariant(mode,lang);
  const { theme } = useTheme();
  const accent = theme?.primary || "#f6c256";
  const storageKey = "dc_modecfg_"+mode;
  const [initial] = React.useState(() => {
    let saved:any = {};
    try { saved = JSON.parse(gameStorage.getItem(storageKey)||"{}"); } catch {}
    return {...spec.defaults,...saved,...params?.config};
  });
  const [format,setFormat]=React.useState<JdcFormat>(["duel","multi","teams"].includes(initial.format)?initial.format:"duel");
  const [view,setView] = React.useState<ClassicConfigView>("guided");
  const [step,setStep] = React.useState(0);
  const [help,setHelp] = React.useState(false);
  const [ids,setIds] = React.useState<string[]>(() => Array.isArray(initial.selectedIds) ? [...new Set<string>(initial.selectedIds.map(String))].slice(0,4) : []);
  const [rounds,setRounds] = React.useState<number>(spec.roundsOptions.includes(initial.rounds) ? initial.rounds : spec.defaults.rounds);
  const [objective,setObjective] = React.useState<number>(spec.objectiveOptions.includes(initial.objective) ? initial.objective : spec.defaults.objective);
  const [matchTimerSec,setMatchTimerSec] = React.useState<number>([0,300,600,900,1200,1800,2700,3600].includes(initial.matchTimerSec)?initial.matchTimerSec:0);
  const [turnTimerSec,setTurnTimerSec] = React.useState<number>([0,30,45,60,90].includes(initial.turnTimerSec)?initial.turnTimerSec:0);
  const [order,setOrder] = React.useState<NativeStartOrderMode>(["manual","bull","random","alternate"].includes(initial.startOrderMode) ? initial.startOrderMode : "alternate");
  const humans = (Array.isArray(store?.profiles) ? store.profiles : []).filter((p:any)=>!isBotLike(p));
  const [bots] = React.useState(()=>{try{return loadBotPlayers();}catch{return [];}});
  const all = [...humans,...bots.map((b:any)=>({...b,isBot:true}))];
  const selected = ids.map(id=>all.find((p:any)=>String(p.id)===id)).filter(Boolean);
  const ready = (mode!=="jdc"||jdcFormatValid(format,selected.length)) && selected.length >= 2 && selected.length <= 4 && selected.some((p:any)=>!isBotLike(p));
  const visible = (s:number) => view==="complete" || s===step;
  const toggle = (id:string) => setIds(prev=>prev.includes(id)?prev.filter(x=>x!==id):prev.length<4?[...prev,id]:prev);
  React.useEffect(()=>{
    try { gameStorage.setItem(storageKey,JSON.stringify({selectedIds:ids,rounds,objective,matchTimerSec,turnTimerSec,startOrderMode:order,...(mode==="jdc"?{format}:{})})); } catch {}
  },[storageKey,ids,rounds,objective,matchTimerSec,turnTimerSec,order,mode,format]);
  const start = () => {
    if (!ready) return;
    let players = selected.map((p:any)=>({id:String(p.id),name:String(p.name||"Joueur"),avatarDataUrl:p.avatarDataUrl||p.avatarUrl||p.avatar||null,isBot:isBotLike(p),botLevel:p.botLevel||p.level||"normal",profileId:isBotLike(p)?null:String(p.id)}));
    if(mode==="jdc")players=assignJdcTeams(players,format);
    if(order==="random") for(let i=players.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[players[i],players[j]]=[players[j]!,players[i]!];}
    if(mode==="jdc"&&format==="teams"){const a=players.filter(p=>(p as any).teamId==="A"),b=players.filter(p=>(p as any).teamId==="B");players=[a[0]!,b[0]!,a[1]!,b[1]!];}
    const config={players,selectedIds:players.map(p=>p.id),playersCount:players.length,humansCount:players.filter(p=>!p.isBot).length,botsEnabled:players.some(p=>p.isBot),rounds,objective,matchTimerSec:mode==="jdc"?0:matchTimerSec,turnTimerSec,startOrderMode:order,...(mode==="jdc"?{format}:{}),partyMode:"arcade",quickParty:false,mode};
    setTab(mode+"_play",{config,players,startOrderMode:order});
  };
  return <div className="page msc-mode-config" style={{paddingBottom:105,color:"#fff"}}>
    <PageHeader difficultyGameId={mode==="game_170"?"v170":mode} title={spec.title} tickerSrc={spec.tickerSrc} left={<BackDot onClick={()=>setTab(mode+"_config")}/>} right={<InfoDot title={spec.infoTitle} content={spec.infoText}/>}/>
    <main style={{maxWidth:760,margin:"auto",padding:"12px",display:"grid",gap:12}}>
      <MssClassicConfigFlow title={spec.title} steps={steps} step={step} view={view} accent={accent} summary={selected.length+" / 4 participants"} onStep={setStep} onView={setView} onHelp={()=>setHelp(v=>!v)}/>
      {visible(0)&&<><MssClassicOverview title={spec.title+" · AWENA VOUS EXPLIQUE"} description={spec.infoText} accent={accent} onHelp={()=>setHelp(v=>!v)}/><DartsRelatedModesPanel gameId={mode==="game_170"?"v170":mode} compact onOpenGame={id=>{const target=dartsFamilyGameNavigation(id);if(target)setTab(target.tab,target.params);}}/></>}
      {help&&<MssQuickPanel title="Règles du jeu">{spec.infoText} Trois fléchettes par volée. En cas d’égalité finale, classement ex æquo.</MssQuickPanel>}
      {mode==="jdc"&&(visible(1)||visible(2))&&<MssQuickPanel title="Format"><MssQuickChoices<JdcFormat> label="Type de partie" options={[{value:"duel",label:"DUEL (2)"},{value:"multi",label:"MULTI (3–4)"},{value:"teams",label:"TEAMS (2v2)"}]} value={format} onChange={setFormat}/>{format==="teams"&&<small>Équipe A : joueurs 1 et 3 · Équipe B : joueurs 2 et 4. Sélectionnez les profils dans cet ordre.</small>}</MssQuickPanel>}
      {visible(1)&&<MssQuickPanel title="Profils locaux"><PlayerPagedSelector usageMode={mode} profiles={humans} selectedIds={ids} onToggle={toggle} maxSelection={4} accent={accent} pageSize={9} modalTitle={"Joueurs "+spec.title} showSelectedSummary={true}/>{!humans.length&&<p>Aucun profil local. Utilisez Partie rapide ou créez un profil.</p>}</MssQuickPanel>}
      {visible(2)&&<MssQuickPanel title="Bots IA"><BotPagedSelector bots={bots} selectedIds={ids} onToggle={toggle} maxSelection={4} accent={accent} label="BOTS IA" showCheckbox={false} showSelectedSummary={false}/><small>2 à 4 participants, dont au moins un joueur humain.</small></MssQuickPanel>}
      {(visible(1)||visible(2)||visible(4))&&<MssQuickPanel title={"Participants sélectionnés · "+selected.length+"/4"}><div style={{display:"flex",gap:10,flexWrap:"wrap"}}>{selected.map((p:any,i:number)=><button type="button" key={p.id} onClick={()=>toggle(String(p.id))} style={{background:"#101724",color:"#fff",border:"1px solid "+accent+"55",borderRadius:14,padding:7,display:"grid",justifyItems:"center",gap:5,maxWidth:110}}><ProfileAvatar profile={p} size={48} showStars={false}/><b style={{fontSize:12,overflowWrap:"anywhere"}}>{i+1}. {p.name}</b><small>{mode==="jdc"&&format==="teams"?"Équipe "+(i%2===0?"A":"B")+" · ":""}{isBotLike(p)?"BOT IA":"Retirer"}</small></button>)}</div></MssQuickPanel>}
      {visible(3)&&<MssQuickPanel title="Règles"><MssQuickChoices label="Rounds (volées par joueur)" options={spec.roundsOptions.map(value=>({value,label:String(value)}))} value={rounds} onChange={setRounds} compact/>{mode==="jdc"?<p>{spec.infoText}</p>:mode==="happy_mille"?<MssQuickChoices label="Objectif" options={spec.objectiveOptions.map(value=>({value,label:value?String(value):"LIBRE"}))} value={objective} onChange={setObjective} compact/>:<p style={{margin:0,color:accent,fontWeight:900}}>170 exact = 1 réussite</p>}{mode!=="jdc"&&<><MssQuickChoices label="Chrono match" options={[0,300,600,900,1200,1800,2700,3600].map(value=>({value,label:value?value/60+" min":"OFF"}))} value={matchTimerSec} onChange={setMatchTimerSec} compact/>{matchTimerSec>0&&<small>Meilleur score au chrono. Égalité : mort subite par tours complets entre les leaders.</small>}</>}<MssQuickChoices label="Chrono volée (alerte uniquement)" options={[0,30,45,60,90].map(value=>({value,label:value?value+" s":"OFF"}))} value={turnTimerSec} onChange={setTurnTimerSec} compact/>{mode==="jdc"?<MssQuickChoices<NativeStartOrderMode> label="Ordre de départ" options={[{value:"manual",label:"MANUEL"},{value:"random",label:"ALÉATOIRE"},{value:"alternate",label:"ALTERNÉ"}]} value={order} onChange={setOrder}/>:<NativeStartOrderConfig initialMode={order} onModeChange={setOrder}/>}</MssQuickPanel>}
      {visible(4)&&<><MssClassicRecap ready={ready} accent={accent} entries={[["Jeu",spec.title],["Participants",selected.length],...(mode==="jdc"?[["Format",format.toUpperCase()] as [string,string]]:[]),["Rounds",rounds],["Chrono volée",turnTimerSec?turnTimerSec+" s":"OFF"],["Objectif",mode==="jdc"?"Meilleur total":mode==="game_170"?"170 exact":objective||"Libre"],["Ordre",order==="bull"?"À la bull":order==="manual"?"Manuel":order==="random"?"Aléatoire":"Alterné"]]}/>{ready?<MssQuickStart onClick={start}/>:<p style={{color:"#ffb2b2"}}>{mode==="jdc"?"DUEL : 2 · MULTI : 3–4 · TEAMS : 4. Au moins un humain.":"Sélectionnez 2 à 4 participants, avec au moins un profil humain."}</p>}</>}
    </main>
  </div>;
}

export default function JdcConfig(props:any){return <JdcConfigBody {...props} mode="jdc"/>;}
