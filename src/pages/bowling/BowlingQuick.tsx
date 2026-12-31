import React, { useMemo, useRef, useState } from "react";
import type { Store, Profile } from "../../lib/types";
import PlayerPagedSelector from "../../components/PlayerPagedSelector";
import TeamPagedSelector from "../../components/TeamPagedSelector";
import ProfileAvatar from "../../components/ProfileAvatar";
import BackDot from "../../components/BackDot";
import InfoDot from "../../components/InfoDot";
import MssParticipantModeIcon from "../../components/config/MssParticipantModeIcon";
import MssSelectorIconButton from "../../components/MssSelectorIconButton";
import { MssClassicConfigFlow, MssClassicRecap, type ClassicConfigView } from "../../components/config/MssClassicConfigFlow";
import { MssConfigCaption, MssConfigFact } from "../../components/config/MssPremiumConfig";
import { useTheme } from "../../contexts/ThemeContext";
import tickerFr from "../../assets/tickers/ticker_bowling_classic_fr.webp";
import tickerEn from "../../assets/tickers/ticker_bowling_classic_en.webp";
import { isBotLike } from "../../lib/bots";
import { loadTeamsBySport } from "../../lib/petanqueTeamsStore";
import { newTenpinGame, LEGACY_BOWLING_KEY } from "../../engine/bowling/bowlingHistory";
import { saveTenpinCheckpoint } from "./bowlingPersistence";
import { getStorageUser } from "../../lib/storage";
import { bowlingTeamOrder, createBakerSession, createBowlingSession, restoreBowlingSession, validBowlingFormat, type BowlingFormat, type BowlingSession, type BowlingTeam } from "../../engine/bowling/bowlingTeams";
import { bowlingVariantName, bowlingRulesText, type BowlingVariant, type BowlingRules } from "../../engine/bowling/bowlingEngine";
import { variantTicker } from "./bowlingVariantAssets";
import "./bowlingQuick.css";

const KEY = LEGACY_BOWLING_KEY;
const TEAM_COLORS = ["#ffc85b","#ff80bc"];
const emptyTeams = (fr:boolean):BowlingTeam[] => [
  {id:"a", name:fr?"Équipe A":"Team A",playerIds:[]},
  {id:"b", name:fr?"Équipe B":"Team B",playerIds:[]},
];
function load(): {session:BowlingSession|null; failed:boolean} {
  try {
    const raw=localStorage.getItem(KEY);
    return {session:raw?restoreBowlingSession(JSON.parse(raw)):null,failed:false};
  } catch { return {session:null,failed:true}; }
}
function shuffled<T>(items:readonly T[]):T[] {
  const result=[...items];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j]!,result[i]!];}
  return result;
}
function move(ids:string[],index:number,delta:number) {
  const result=[...ids], next=index+delta;
  if(next>=0&&next<result.length) [result[index],result[next]]=[result[next]!,result[index]!];
  return result;
}

export default function BowlingQuick({store,french,onBack,arcade=false,variant="classic",onStart}:{store?:Store;french:boolean;onBack:()=>void;arcade?:boolean;variant?:BowlingVariant;onStart:(id:string)=>void}) {
  const {theme}=useTheme();
  const ACCENT=theme.primary||"#48d9ff";
  const [step,setStep]=useState(0);
  const [configView,setConfigView]=useState<ClassicConfigView>("guided");
  const [guestOpen,setGuestOpen]=useState(false);
  const [help,setHelp]=useState(false);
  const steps=french?["Participants","Ordre de départ","Récapitulatif"]:["Participants","Playing order","Summary"];
  const ticker=variant==="classic"?(french?tickerFr:tickerEn):variantTicker(variant,french);
  const baker=variant==="baker",handicap=variant==="handicap",modeTitle=bowlingVariantName(variant).toUpperCase();
  const showStep=(index:number)=>configView==="complete"||step===index;
  const stepTo=(index:number)=>setStep(Math.max(0,Math.min(steps.length-1,index)));
  const t=(fr:string,en:string)=>french?fr:en;
  const profiles=useMemo(()=>Array.from(new Map((store?.profiles??[]).filter(p=>p.id&&p.name&&!isBotLike(p)).map(p=>[String(p.id),p])).values()),[store?.profiles]);
  const [guests,setGuests]=useState<Profile[]>([]);
  const all=useMemo(()=>[...profiles,...guests],[profiles,guests]);
  const byId=useMemo(()=>new Map(all.map(p=>[String(p.id),p])),[all]);
  const [format,setFormat]=useState<BowlingFormat>(baker?"teams":"solo");
  const [selected,setSelected]=useState<string[]>(()=>{const profile=profiles.find(p=>p.id===store?.activeProfileId)??profiles[0];return profile?[String(profile.id)]:[];});
  const [teams,setTeams]=useState<BowlingTeam[]>(()=>emptyTeams(french));
  const [size,setSize]=useState(baker?5:2);
  const [reference,setReference]=useState("200"),[percent,setPercent]=useState("90"),[averages,setAverages]=useState<Record<string,string>>({});
  const [guestName,setGuestName]=useState("");
  const [initial]=useState(load);
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const pendingStart=useRef<{key:string;game:ReturnType<typeof newTenpinGame>}|null>(null);
  const [error,setError]=useState(initial.failed?t("Ancienne sauvegarde illisible, conservée.","Unreadable legacy save, retained."):"");
  const [savedTeams]=useState(()=> {
    try{return Array.from(new Map([...loadTeamsBySport("darts"),...loadTeamsBySport("bowling")].map(team=>[team.id,team])).values());}
    catch{return [];}
  });
  const cap=format==="solo"?1:format==="duel"?2:12;
  const ids=selected.filter(id=>byId.has(id));
  const teamMode=format==="teams";
  const canStart=teamMode?teams.every(team=>team.playerIds.length===size&&team.playerIds.every(id=>byId.has(id)))&&new Set(teams.flatMap(team=>team.playerIds)).size===size*2:validBowlingFormat(format,ids.length);
  const rosterIds=teamMode?teams.flatMap(team=>team.playerIds):ids;
  const validNumber=(value:string|undefined,min:number,max:number)=>value!==undefined&&value.trim()!==""&&Number.isFinite(Number(value))&&Number(value)>=min&&Number(value)<=max;
  const handicapReady=!handicap||(validNumber(reference,1,300)&&Number.isInteger(Number(reference))&&validNumber(percent,0,100)&&rosterIds.every(id=>validNumber(averages[id],0,300)));
  function changeFormat(next:BowlingFormat){
    setFormat(next);
    if(next!=="teams")setSelected(prev=>prev.slice(0,next==="solo"?1:next==="duel"?2:12));
  }
  function toggle(id:string){
    setSelected(prev=>prev.includes(id)?prev.filter(x=>x!==id):cap===1?[id]:prev.length<cap?[...prev,id]:prev);
  }
  function toggleMember(index:number,id:string) {
    setTeams(prev=>{
      const own=prev[index],other=prev[1-index];
      if(!own||!other)return prev;
      if(own.playerIds.includes(id))return prev.map((team,i)=>i===index?{...team,playerIds:team.playerIds.filter(x=>x!==id)}:team);
      if(other.playerIds.includes(id)||own.playerIds.length>=size)return prev;
      return prev.map((team,i)=>i===index?{...team,playerIds:[...team.playerIds,id]}:team);
    });
  }
  function addGuest(){
    const name=guestName.trim();if(!name||guests.length>=12)return;
    const id="bowling-guest-"+(globalThis.crypto?.randomUUID?.()??Date.now()+"-"+Math.random());
    setGuests(prev=>[...prev,{id,name}]);setGuestName("");setGuestOpen(false);
    if(teamMode){const index=teams.findIndex(team=>team.playerIds.length<size);if(index>=0)toggleMember(index,id);}
    else if(ids.length<cap||cap===1)toggle(id);
  }
  function chooseSaved(index:number,id:string) {
    const team=savedTeams.find(team=>team.id===id);
    const members=[...new Set((team?.playerIds??[]).map(String))].filter(pid=>byId.has(pid));
    if(!team||members.length!==size||members.some(pid=>teams[1-index]?.playerIds.includes(pid)))return;
    setTeams(prev=>prev.map((row,i)=>i===index?{...row,name:team.name,playerIds:members}:row));
  }
  async function launch(session:BowlingSession,legacy=false){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError("");
    const scope=getStorageUser();
    try{
      // Legacy global P4 key is imported only by explicit confirmation. No silent cross-account import.
      const key=JSON.stringify([scope,arcade,legacy,session]);
      const game=pendingStart.current?.key===key?pendingStart.current.game:newTenpinGame(session,arcade);
      pendingStart.current={key,game};
      await saveTenpinCheckpoint(game,scope);
      if(legacy){try{localStorage.removeItem(KEY);}catch{}}
      pendingStart.current=null;
      onStart(game.id);
    }catch{setError(t("Sauvegarde non confirmée. Réessaie.","Save not confirmed. Try again."));}
    finally{lock.current=false;setBusy(false);}
  }
  function start(){
    if(!canStart||!handicapReady||lock.current)return;
    try{
      const chosen=teamMode?bowlingTeamOrder(teams,baker?5:4):ids;
      const roster=chosen.map(id=>({id,name:byId.get(id)!.name}));
      const rules:BowlingRules|undefined=variant==="no-tap-9"||variant==="no-tap-8"?{variant}:handicap?{variant:"handicap",reference:Number(reference),percent:Number(percent),averages:Object.fromEntries(chosen.map(id=>[id,Number(averages[id])]))}:undefined;
      void launch(baker?createBakerSession(roster,teams):createBowlingSession(roster,teamMode?teams:[],rules));
    }catch{setError(t("Vérifie la sélection des joueurs.","Check the selected players."));}
  }
  const orderPreview=teamMode&&canStart?bowlingTeamOrder(teams,baker?5:4):ids;
  const avatar=(id:string,name:string,size=32)=><ProfileAvatar profile={byId.get(id)??{id,name}} size={size} showStars={false} showDartOverlay={false} fallbackMode="local"/>;
  const orderList=(list:string[],onMove:(i:number,d:number)=>void,onRemove:(id:string)=>void)=><ol className="bq-order">{list.map((id,i)=><li key={id}>
    <span className="bq-index">{i+1}</span>{avatar(id,byId.get(id)?.name??id)}
    <strong>{byId.get(id)?.name??id}</strong>
    <button type="button" disabled={!i} aria-label={t("Monter","Move up")} onClick={()=>onMove(i,-1)}>↑</button>
    <button type="button" disabled={i===list.length-1} aria-label={t("Descendre","Move down")} onClick={()=>onMove(i,1)}>↓</button>
    <button type="button" aria-label={t("Retirer","Remove")} onClick={()=>onRemove(id)}>×</button>
  </li>)}</ol>;
  const rules=bowlingRulesText(variant,french);
  const modeName=format==="teams"?t("ÉQUIPES","TEAMS"):format.toUpperCase();
  const participantCount=teamMode?teams.flatMap(team=>team.playerIds).length:ids.length;
  const ready=canStart&&handicapReady&&(!teamMode||teams.every(team=>!!team.name.trim()));
  const card:React.CSSProperties={background:"rgba(10,12,24,.96)",borderRadius:19,border:`1px solid ${ACCENT}43`,padding:15,minWidth:0,boxShadow:"0 12px 25px rgba(0,0,0,.32)"};
  const smallChoice=(active:boolean):React.CSSProperties=>({borderRadius:999,border:`1px solid ${active?ACCENT:"rgba(255,255,255,.14)"}`,background:active?`${ACCENT}18`:"rgba(255,255,255,.02)",color:active?ACCENT:"#d5d9e8",padding:"8px 13px",fontWeight:900,fontSize:11,cursor:"pointer"});
  return <main className="mss-bowling-quick screen x01-config-v3-screen msc-mode-config bq-native-config" style={{"--bq-accent":ACCENT} as React.CSSProperties} aria-label={"Bowling "+modeTitle}>
    <header className="msc-mode-config-header bq-native-header">
      <div className="msc-config-ticker-frame bq-classic-ticker-frame">
        <img className="msc-config-ticker-image" src={ticker} alt={variant==="classic"?t("BOWLING CLASSIQUE","BOWLING CLASSIC"):"BOWLING "+modeTitle} draggable={false}/>
        <div className="bq-header-back"><BackDot onClick={()=>{if(!lock.current)onBack();}} size={36} title={t("Retour","Back")}/></div>
        <div className="bq-header-info"><InfoDot title={modeTitle} size={36} disableAwenaTakeover content={<p>{rules}</p>}/></div>
      </div>
    </header>
    <div className="bq-native-body">
      {variant==="classic"&&initial.session&&<button type="button" className="bq-native-launch" disabled={busy} style={smallChoice(false)} onClick={()=>{if(window.confirm(t("Importer cette ancienne partie dans l’historique du compte actuel ?","Import this legacy game into the current account history?")))void launch(initial.session!,true);}}>{t("Reprendre ancienne sauvegarde P4","Resume legacy P4 save")}</button>}
      <div className="bq-native-mode-label" style={{color:ACCENT}}>{arcade?"ARCADE":t("PARTIE RAPIDE","QUICK GAME")} · {modeTitle}</div>
      <MssClassicConfigFlow title={modeTitle} steps={steps} step={step} view={configView} accent={ACCENT} summary={modeName} onStep={stepTo} onView={setConfigView} onHelp={()=>setHelp(true)} progressiveSingleLine/>
      <div className="bq-native-sections">
        {showStep(0)&&<section style={card} className="bq-native-participants">
          <MssConfigCaption accent={ACCENT}>{t("PARTICIPANTS","PARTICIPANTS")}</MssConfigCaption>
          <div className="bq-native-formats" role="group" aria-label={t("Format des participants","Participant format")}>
          {(baker?["teams"] as const:["solo","duel","teams","multi"] as const).map(f=><button type="button" key={f} aria-pressed={format===f} onClick={()=>changeFormat(f)} style={{minWidth:0,minHeight:88,borderRadius:15,cursor:"pointer",display:"grid",placeContent:"center",justifyItems:"center",gap:8,background:format===f?`${ACCENT}20`:"rgba(255,255,255,.025)",border:`1px solid ${format===f?ACCENT:ACCENT+"60"}`,color:ACCENT,boxShadow:format===f?`0 0 15px ${ACCENT}2c`:"none"}}>
            <MssParticipantModeIcon kind={f} size={36}/><span style={{fontSize:11.5,fontWeight:950,letterSpacing:.4}}>{f==="teams"?t("ÉQUIPES","TEAMS"):f.toUpperCase()}</span>
          </button>)}</div>
          {teamMode?<><div className="bq-native-size">{(baker?[2,3,4,5]:[2,3,4]).map(n=><button type="button" key={n} aria-pressed={size===n} style={smallChoice(size===n)} onClick={()=>{setSize(n);setTeams(prev=>prev.map(team=>({...team,playerIds:team.playerIds.slice(0,n)})));}}>{n} × {n}</button>)}</div>
          <div className="bq-team-config">{teams.map((team,index)=>{
            const other=teams[1-index]!;
            const candidates=all.filter(p=>!other.playerIds.includes(String(p.id)));
            const eligible=savedTeams.filter(row=>{const members=[...new Set((row.playerIds??[]).map(String))].filter(id=>byId.has(id));return members.length===size&&!members.some(id=>other.playerIds.includes(id));});
            const selectedSaved=eligible.filter(row=>row.name===team.name&&row.playerIds?.every(id=>team.playerIds.includes(String(id)))).map(row=>row.id);
            return <article key={team.id} style={{"--team-color":TEAM_COLORS[index]} as React.CSSProperties}>
              <div className="bq-team-title"><input aria-label={t("Nom équipe","Team name")} value={team.name} maxLength={40} onChange={e=>setTeams(prev=>prev.map((row,i)=>i===index?{...row,name:e.target.value}:row))}/><b>{team.playerIds.length}/{size}</b></div>
              <PlayerPagedSelector usageMode="sport_bowling_tenpin" profiles={candidates} selectedIds={team.playerIds} onToggle={(id:string)=>toggleMember(index,id)} maxSelection={size} accent={TEAM_COLORS[index]} pageSize={9} modalTitle={team.name} showSelectedSummary={true} showProfileStarring={false}/>
              {eligible.length>0&&<TeamPagedSelector teams={eligible} selectedIds={selectedSaved} onToggle={(id:string)=>chooseSaved(index,id)} accent={TEAM_COLORS[index]} modalTitle={t("Équipes MSS enregistrées","Saved MSS teams")} chooseLabel={t("Équipe enregistrée","Saved team")} triggerOnly={true} closeOnSelect={true}/>}
            </article>;
          })}</div>
          <div className="bq-native-toolbar"><MssSelectorIconButton icon="shuffle" label={t("Brassage aléatoire","Shuffle teams")} accent={ACCENT} disabled={!canStart} onClick={()=>{const mix=shuffled(teams.flatMap(team=>team.playerIds));setTeams(prev=>prev.map((team,i)=>({...team,playerIds:mix.slice(i*size,(i+1)*size)})));}}/></div>
          </>:<div className="bq-native-player-picker"><PlayerPagedSelector usageMode="sport_bowling_tenpin" profiles={all} selectedIds={ids} onToggle={toggle} maxSelection={format==="solo"?undefined:cap} accent={ACCENT} pageSize={9} modalTitle={t("Choisir les joueurs","Choose players")} showSelectedSummary={true} showProfileStarring={false} closeOnSelect={format==="solo"}/></div>}
          <div className="bq-native-toolbar"><MssSelectorIconButton icon="plus" label={t("Ajouter un invité","Add guest")} accent={ACCENT} active={guestOpen} onClick={()=>setGuestOpen(v=>!v)}/><span style={{color:theme.textSoft,fontSize:11,fontWeight:800}}>{participantCount} {t("joueur(s)","player(s)")}</span></div>
          {guestOpen&&<form className="bq-guest" onSubmit={e=>{e.preventDefault();addGuest();}}><input autoFocus value={guestName} placeholder={t("Nom invité","Guest name")} maxLength={40} onChange={e=>setGuestName(e.target.value)}/><button type="submit" disabled={!guestName.trim()||guests.length>=12} style={smallChoice(true)}>{t("Ajouter","Add")}</button></form>}
        </section>}
        {showStep(1)&&<section style={card} className="bq-native-order"><MssConfigCaption accent={ACCENT}>{t("ORDRE DE DÉPART","PLAYING ORDER")}</MssConfigCaption>
          {teamMode?<><div className="bq-native-toolbar"><MssSelectorIconButton icon="alternate-order" label={t("Inverser équipes","Swap teams")} accent={ACCENT} onClick={()=>setTeams(prev=>[prev[1]!,prev[0]!])}/></div>
          {teams.map((team,index)=><div key={team.id}><MssConfigCaption accent={TEAM_COLORS[index]}>{team.name}</MssConfigCaption>{orderList(team.playerIds,(i,d)=>setTeams(prev=>prev.map((row,j)=>j===index?{...row,playerIds:move(row.playerIds,i,d)}:row)),id=>toggleMember(index,id))}</div>)}
          {canStart&&<div className="bq-preview"><MssConfigCaption accent={ACCENT}>{baker?t("ROTATION PAR FRAME","FRAME ROTATION"):t("ORDRE ALTERNÉ","ALTERNATING ORDER")}</MssConfigCaption><div>{orderPreview.map(id=><span key={id}>{avatar(id,byId.get(id)?.name??id,28)}{byId.get(id)?.name}</span>)}</div></div>}</>:<>
          <div className="bq-native-toolbar"><MssSelectorIconButton icon="random-order" label={t("Ordre aléatoire","Random order")} accent={ACCENT} disabled={ids.length<2} onClick={()=>setSelected(shuffled(ids))}/></div>{orderList(ids,(i,d)=>setSelected(prev=>move(prev,i,d)),toggle)}</>}
        </section>}
        {showStep(2)&&<section className="bq-native-recap" style={{...card,borderColor:`${ACCENT}66`,background:"linear-gradient(155deg,rgba(22,23,35,.97),rgba(8,10,21,.97))"}}>
          <MssClassicRecap accent={ACCENT} ready={ready} entries={[[t("Format","Format"),modeName],[t("Joueurs","Players"),participantCount],[t("Frames","Frames"),10],[t("Score","Score"),baker?t("Score partagé","Shared score"):teamMode?t("Cumul par équipe","Team total"):t("Individuel","Individual")]]}/>
          <MssConfigCaption accent={ACCENT}>{t("JOUEURS EN JEU","PLAYERS")}</MssConfigCaption>
          <div className="bq-recap-medallions">{(teamMode?(canStart?orderPreview:teams.flatMap(team=>team.playerIds)):ids).map(id=><div key={id}>{avatar(id,byId.get(id)?.name??id,54)}<strong>{byId.get(id)?.name??id}</strong></div>)}</div>
          {handicap&&<div className="bq-handicap-config"><MssConfigCaption accent={ACCENT}>{t("COMPENSATION","HANDICAP ALLOWANCE")}</MssConfigCaption><label>{t("Référence","Reference")}<input type="number" min={1} max={300} step={1} value={reference} onChange={e=>setReference(e.target.value)}/></label><label>{t("Pourcentage","Percentage")}<input type="number" min={0} max={100} value={percent} onChange={e=>setPercent(e.target.value)}/></label>{rosterIds.map(id=><label key={id}>{byId.get(id)?.name} · {t("moyenne","average")}<input type="number" min={0} max={300} step="0.1" value={averages[id]??""} onChange={e=>setAverages(prev=>({...prev,[id]:e.target.value}))}/>{validNumber(averages[id],0,300)&&validNumber(reference,1,300)&&validNumber(percent,0,100)&&<b>+{Math.floor(Math.max(0,Number(reference)-Number(averages[id]))*Number(percent)/100)}</b>}</label>)}<small>{t("Renseigne la moyenne réelle ou convenue de chaque joueur.","Enter each player's actual or agreed average.")}</small></div>}
          {baker&&<MssConfigFact label={t("Rotation","Rotation")} value={teams.map(team=>team.name+": "+Array.from({length:10},(_,i)=>byId.get(team.playerIds[i%size]??"")?.name??"–").join(" → ")).join(" / ")}/>}
          <MssConfigFact label={t("Saisie","Input")} value={t("Quilles · Strike · Spare","Pins · Strike · Spare")}/>
          <button type="button" className="bq-native-launch" disabled={!ready||busy} onClick={start} style={{background:`linear-gradient(90deg, ${ACCENT}, #ffe4a4)`,color:"#161823",boxShadow:`0 0 19px ${ACCENT}30`}}>{t("LANCER LA PARTIE","START GAME")}</button>
        </section>}
      </div>
      {help&&<div role="presentation" className="bq-native-help" onClick={()=>setHelp(false)}><section role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()} style={card}><MssConfigCaption accent={ACCENT}>{modeTitle}</MssConfigCaption><p>{rules}</p><button type="button" style={smallChoice(true)} onClick={()=>setHelp(false)}>{t("Fermer","Close")}</button></section></div>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </main>;
}
