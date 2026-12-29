import React from "react";
import {useLang} from "../../contexts/LangContext";
import {useTheme} from "../../contexts/ThemeContext";
import {getStorageUser} from "../../lib/storage";
import {History} from "../../lib/history";
import {isBotLike} from "../../lib/bots";
import type {Store} from "../../lib/types";
import PlayerPagedSelector from "../../components/PlayerPagedSelector";
import BackDot from "../../components/BackDot";
import ProfileAvatar from "../../components/ProfileAvatar";
import {TenpinPages,TenpinIconNav,chunks,useTenpinPageSize} from "../bowling/TenpinPremiumUI";
import {createCompetition,competitionFinished,competitionStandings,reserveAttempt,scoreFixture,type PrecisionCompetition,type CompetitionSport,type Fixture} from "../../engine/axe/precisionCompetition";
import {createBowlingSession} from "../../engine/bowling/bowlingTeams";
import {newTenpinGame,restoreTenpinRecord,tenpinStats} from "../../engine/bowling/bowlingHistory";
import {saveTenpinCheckpoint} from "../bowling/bowlingPersistence";
import {newAxeGame,restoreAxe,axeView} from "../../engine/axe/axeEngine";
import {saveAxe} from "../axe/axePersistence";
import "./../axe/axeLocal.css";
import "../bowling/bowlingTenpin.css";
const key=(sport:CompetitionSport,scope:string|null)=>"mss_precision_competitions_v1:"+sport+":"+JSON.stringify(scope);
function read(sport:CompetitionSport,scope:string|null):PrecisionCompetition[]{const raw=localStorage.getItem(key(sport,scope));if(!raw)return [];const data=JSON.parse(raw);if(!Array.isArray(data)||data.some(x=>x.sport!==sport||!Array.isArray(x.fixtures)||!Array.isArray(x.players)))throw Error("INVALID_STORAGE");return data;}
function write(sport:CompetitionSport,scope:string|null,items:PrecisionCompetition[]){if(getStorageUser()!==scope)throw Error("ACCOUNT_CHANGED");localStorage.setItem(key(sport,scope),JSON.stringify(items));}
function replace(sport:CompetitionSport,scope:string|null,c:PrecisionCompetition){const items=read(sport,scope),next=[c,...items.filter(x=>x.id!==c.id)];write(sport,scope,next);return next;}
function fixtureScores(c:PrecisionCompetition,f:Fixture,row:any){
 if(row.status!=="finished")return null;
 const stats=c.sport==="bowling"?(()=>{const g=restoreTenpinRecord(row);if((g.session.match.rules?.variant??"classic")!==c.variant)throw Error("WRONG_VARIANT");return tenpinStats(g.session).map(p=>({id:p.id,score:p.finalScore}));})():((g)=>{if(g.variant||g.rounds!==10||g.bonus||g.teams.length)throw Error("WRONG_RULES");return axeView(g).players;})(restoreAxe(row));
 if(stats.length!==2||!stats.some(p=>p.id===f.a)||!stats.some(p=>p.id===f.b))throw Error("WRONG_PLAYERS");
 return [stats.find(p=>p.id===f.a)!.score!,stats.find(p=>p.id===f.b)!.score!] as const;
}
export default function PrecisionCompetitions({sport,store,go,view,onBack,kind,initialId}:{sport:CompetitionSport;store?:Store;go:(r:any,p?:any)=>void;view:"create"|"resume"|"consult";onBack:()=>void;kind:"league"|"knockout";initialId?:string}){
 const {lang}=useLang(),{theme}=useTheme(),fr=String(lang).startsWith("fr"),t=(a:string,b:string)=>fr?a:b,scope=React.useRef(getStorageUser()),[items,setItems]=React.useState<PrecisionCompetition[]>([]),[selected,setSelected]=React.useState(initialId??""),[name,setName]=React.useState(""),[ids,setIds]=React.useState<string[]>([]),[variant,setVariant]=React.useState<PrecisionCompetition["variant"]>("classic"),[tab,setTab]=React.useState<"fixtures"|"ranking">("fixtures"),[busy,setBusy]=React.useState(false),[error,setError]=React.useState(""),[statuses,setStatuses]=React.useState<Record<string,string>>({}),size=useTenpinPageSize(5,2,3);
 const loading=React.useRef(false),alive=React.useRef(true);
 React.useEffect(()=>{alive.current=true;return()=>{alive.current=false};},[]);
 const profiles=(store?.profiles??[]).filter(p=>p.id&&p.name&&!isBotLike(p));
 const current=items.find(c=>c.id===selected);
 function update(c:PrecisionCompetition){const next=replace(sport,scope.current,c);if(alive.current)setItems(next);}
 async function refresh(){if(loading.current)return;loading.current=true;setBusy(true);setError("");try{
  let all=read(sport,scope.current);const marks:Record<string,string>={};
  for(let c of all){
   for(const f of [...c.fixtures]){const id=f.attempts.at(-1);if(f.result||!id)continue;const row=await History.get(id);if(getStorageUser()!==scope.current)throw Error("ACCOUNT_CHANGED");if(!row){marks[f.id]="missing";continue;}if(row.status!=="finished"){marks[f.id]="running";continue;}const scores=fixtureScores(c,f,row)!;const next=scoreFixture(c,f.id,id,...scores);if(next===c)marks[f.id]="tie";else c=next;}
   all=all.map(x=>x.id===c.id?c:x);
  }
  write(sport,scope.current,all);if(alive.current){setItems(all);setStatuses(marks);}
 }catch{if(alive.current)setError(t("Lecture des compétitions non confirmée. Réessaie.","Competition read not confirmed. Retry."));}finally{loading.current=false;if(alive.current)setBusy(false);}}
 React.useEffect(()=>{void refresh()},[]);
 async function launch(f:Fixture){if(!current||loading.current||f.result)return;loading.current=true;setBusy(true);setError("");try{
  let c=current;let id=f.attempts.at(-1);let row=id?await History.get(id):null;
  if(row?.status==="finished"){const scores=fixtureScores(c,f,row)!;const next=scoreFixture(c,f.id,id!,...scores);if(next!==c){update(next);return;}id=undefined;row=null;}
  if(!id){id=(sport==="bowling"?"tenpin-":"axe-")+(globalThis.crypto?.randomUUID?.()??Date.now()+"-"+Math.random());c=reserveAttempt(c,f.id,id);update(c);}
  const players=[f.a,f.b].map(id=>c.players.find(p=>p.id===id)!);
  if(!row){if(sport==="bowling")await saveTenpinCheckpoint(newTenpinGame(createBowlingSession(players,[],c.variant==="classic"?undefined:{variant:c.variant}),false,Date.now(),id),scope.current);else await saveAxe(newAxeGame(players,10,false,[],id),scope.current);}
  else{if(sport==="bowling")restoreTenpinRecord(row);else restoreAxe(row);}
  if(alive.current&&getStorageUser()===scope.current)go(sport==="bowling"?"bowling_tenpin_play":"axe_local_play",{precisionSport:sport,resumeId:id,precisionCompetitionId:c.id});
 }catch{if(alive.current)setError(t("Partie non confirmée. Réessaie.","Match not confirmed. Retry."));}finally{loading.current=false;if(alive.current)setBusy(false);}}
 const valid=!!name.trim()&&ids.length>=2&&(kind==="league"||[2,4,8,16].includes(ids.length));
 function create(){if(!valid||busy||loading.current)return;try{const players=ids.map(id=>profiles.find(p=>p.id===id)).filter((p):p is NonNullable<typeof p>=>!!p).map(p=>({id:p.id,name:p.name}));if(players.length!==ids.length)throw Error("MISSING_PLAYER");const c=createCompetition(sport,name,kind,players,variant);update(c);setSelected(c.id);}catch{setError(t("Création non confirmée.","Creation not confirmed."));}}
 const label=(id:string)=>current?.players.find(p=>p.id===id)?.name??id;
 return <main className="axe-page tenpin-report" style={{"--tenpin-accent":theme.primary} as React.CSSProperties}><header className="axe-competition-head"><BackDot onClick={()=>current&&!initialId?setSelected(""):onBack()}/><h2>{current?.name??(kind==="league"?t("LIGUE / CHAMPIONNAT","LEAGUE / CHAMPIONSHIP"):t("TOURNOI","TOURNAMENT"))}</h2><button disabled={busy} onClick={()=>void refresh()} aria-label={t("Actualiser","Refresh")}>↻</button></header>{error&&<p role="alert">{error}</p>}{current?<>{current.format==="knockout"&&competitionFinished(current)&&<h2>{t("VAINQUEUR","WINNER")} · {label(current.fixtures.at(-1)!.result!.winner!)}</h2>}<small>{current.format==="league"?t("2 pts victoire · 1 pt nul · 0 défaite","2 pts win · 1 pt draw · 0 loss"):t("Élimination directe · égalité : rejouer","Knockout · tie: replay")} · {competitionFinished(current)?t("Terminée","Finished"):t("En cours","Ongoing")}</small><TenpinIconNav items={[{id:"fixtures",label:t("MATCHS","MATCHES"),icon:"score"},{id:"ranking",label:current.format==="league"?t("CLASSEMENT","RANKING"):t("BILAN","SUMMARY"),icon:"ranking"}]} active={tab} onChange={setTab} label={t("Compétition","Competition")}/>{tab==="fixtures"?<TenpinPages pages={chunks(current.fixtures,size).map(group=><div className="axe-box">{group.map(f=><div className="axe-fixture" key={f.id}><small>{current.format==="knockout"?t("Tour ","Round ")+f.round:t("Match","Match")}</small><div><strong>{label(f.a)}</strong><b>{f.result?f.result.a+" : "+f.result.b:"–"}</b><strong>{label(f.b)}</strong></div>{!f.result&&<button disabled={busy} onClick={()=>void launch(f)}>{statuses[f.id]==="tie"?t("Égalité · rejouer","Tie · replay"):statuses[f.id]==="running"?t("Reprendre","Resume"):t("Jouer","Play")}</button>}</div>)}</div>)}/>:<TenpinPages pages={chunks(competitionStandings(current),size).map(group=><div className="axe-box"><div className="axe-rank"><strong>{t("Joueur","Player")}</strong><small>J · V · N · D</small><b>{current.format==="league"?"PTS":t("Score","Score")}</b></div>{group.map(p=><div className="axe-rank" key={p.id}><ProfileAvatar profile={profiles.find(x=>x.id===p.id)??p} size={30} showStars={false} showDartOverlay={false}/><strong>{p.name}</strong><small>{p.played} · {p.wins} · {p.draws} · {p.losses}</small><b>{current.format==="league"?p.points:p.for}</b></div>)}</div>)}/>}</>:view==="create"?<div className="axe-box"><input placeholder={t("Nom de la compétition","Competition name")} value={name} onChange={e=>setName(e.target.value)} maxLength={70}/>{sport==="bowling"&&<select value={variant} onChange={e=>setVariant(e.target.value as typeof variant)}><option value="classic">Ten-pin</option><option value="no-tap-9">No Tap 9</option><option value="no-tap-8">No Tap 8</option></select>}<PlayerPagedSelector usageMode={sport==="bowling"?"sport_bowling_tenpin":"sport_axe_throwing_local"} profiles={profiles} selectedIds={ids} onToggle={(id:string)=>setIds(v=>v.includes(id)?v.filter(x=>x!==id):v.length<16?[...v,id]:v)} maxSelection={16} accent={theme.primary} pageSize={9} modalTitle={t("Participants","Participants")} showSelectedSummary showProfileStarring={false}/><small>{kind==="league"?t("2 à 16 joueurs · chacun rencontre tous les autres","2–16 players · all play each other"):t("2, 4, 8 ou 16 joueurs · élimination directe","2, 4, 8 or 16 players · knockout")}</small><button className="axe-start" disabled={!valid||busy} onClick={create}>{t("CRÉER","CREATE")}</button></div>:<TenpinPages pages={chunks(items.filter(c=>c.format===kind&&(view==="consult"?competitionFinished(c):!competitionFinished(c))),size).map(group=><div className="axe-box">{group.map(c=><button key={c.id} onClick={()=>setSelected(c.id)}>{c.name} · {c.players.length} {t("joueurs","players")} · {c.fixtures.filter(f=>f.result).length}/{c.fixtures.length}</button>)}</div>).concat(items.some(c=>c.format===kind&&(view==="consult"?competitionFinished(c):!competitionFinished(c)))?[]:[<p>{t("Aucune compétition.","No competitions.")}</p>])}/>}</main>;
}
