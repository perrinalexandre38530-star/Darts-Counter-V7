import * as React from "react";
import ProfileAvatar from "../ProfileAvatar";
import { BottomNavIcon } from "../BottomNav";
import ShoveFloatingHeader from "../ShoveFloatingHeader";
import ShoveActivePlayerCard from "../ShoveActivePlayerCard";
import "./ScoreRacePremium.css";

type Player={id:string;name:string;teamId?:string;avatarDataUrl?:string|null;avatarUrl?:string|null;isBot?:boolean};
type NavIcon=React.ComponentProps<typeof BottomNavIcon>["name"];
export type RaceDockAction={id:string;label:string;icon:NavIcon;run:()=>void;disabled?:boolean};
/** Les quatre panneaux de référence SHOVE, puis les règles ; le tableau garde son accès dédié. */
export function RacePremiumDock({actions,open,ticker}:{actions:RaceDockAction[];open?:string|null;ticker?:string}){
 const order=["stats","ranking","players","log","rules"];
 const main=order.flatMap(id=>actions.filter(a=>a.id===id));
 const details=actions.filter(a=>!order.includes(a.id));
 return <div className="mss-race-tools" aria-label="Panneaux de la partie">
  <nav className="race-premium-dock" aria-label="Statistiques, classement, joueurs, logs et règles">{main.map(a=><button type="button" className={a.id==="players"?"mss-race-players-trigger":""} key={a.id} onClick={a.run} disabled={a.disabled} aria-haspopup="dialog" aria-expanded={open===a.id} title={a.label} aria-label={a.label} style={a.id==="players"&&ticker?{backgroundImage:`linear-gradient(90deg,rgba(4,8,15,.9),rgba(4,8,15,.6)),url(${ticker})`}:undefined}><span className="race-premium-icon"><BottomNavIcon name={a.icon} size={22}/></span><small>{a.label}</small></button>)}</nav>
  {!!details.length&&<div className="mss-race-detail-buttons">{details.map(a=><button type="button" key={a.id} onClick={a.run} disabled={a.disabled} aria-haspopup="dialog" aria-expanded={open===a.id} title={a.label} aria-label={a.label}><BottomNavIcon name={a.icon} size={20}/><b>{a.label}</b><span aria-hidden="true">›</span></button>)}</div>}
 </div>;
}
export function RacePremiumHero({player,accent,score,unit,objective,detail,progress,meta,status,onObjective,darts}:{player:Player;accent:string;score:React.ReactNode;unit:string;objective:React.ReactNode;detail:string;progress?:number;meta:string;status?:string;onObjective:()=>void;darts:readonly {v:number;mult:1|2|3}[]}){
 return <ShoveActivePlayerCard profile={player} name={player.name} accent={accent} ruleSet="traditional" closedCases={0} totalCases={0} darts={darts} onObjective={onObjective} raceMetric={{value:score,label:unit,objective,objectiveDetail:detail,meta,status,progress}}/>;
}
/** Scoreboard : médaillons dans l'ordre de passage, actif éclairé, un clic pour les détails. */
export function RacePremiumRoster({players,active,accent,onSelect,values}:{players:Player[];active:number;accent:string;onSelect:(i:number)=>void;values:{score:React.ReactNode;detail:React.ReactNode}[]}){
 return <div className="race-premium-roster" style={{"--roster-count":players.length} as React.CSSProperties} aria-label="Ordre de passage" data-count={players.length}>
  {players.map((p,i)=><button type="button" key={p.id} className={i===active?"is-active":""} onClick={()=>onSelect(i)} aria-label={p.name+(i===active?" · joueur actif":"")+" · détails"} aria-current={i===active?"true":undefined}>
   <ProfileAvatar profile={p} size={38} showStars={false} ringColor={i===active?accent:"#58677b"}/>
   <span><b>{p.name}</b><small>{values[i]?.detail}</small></span><strong>{values[i]?.score}</strong>
  </button>)}
 </div>;
}
/** Vue liste séparée du classement : ordre initial, joueur actif, profil et résultat. */
export function RacePremiumPlayers({players,active,accent,values,onSelect,finished=false}:{players:Player[];active:number;accent:string;values:{score:React.ReactNode;detail:React.ReactNode}[];onSelect:(i:number)=>void;finished?:boolean}){
 return <div className="mss-race-player-list">{players.map((p,i)=><button type="button" key={p.id} className={!finished&&i===active?"is-active":""} onClick={()=>onSelect(i)}><span className="mss-race-player-order">{i+1}</span><ProfileAvatar profile={p} size={48} showStars={false} ringColor={!finished&&i===active?accent:"#58677b"}/><span className="mss-race-player-info"><b>{p.name}</b><small>{!finished&&i===active?"JOUEUR ACTIF · ":""}{p.isBot?"BOT IA · ":""}{values[i]?.detail}</small></span><strong>{values[i]?.score}</strong><span aria-hidden="true">›</span></button>)}</div>;
}
export function RacePremiumMetrics({values,onOpen}:{values:{label:string;value:React.ReactNode}[];onOpen:()=>void}){
 return <button type="button" className="race-premium-metrics" onClick={onOpen} aria-label="Ouvrir les statistiques détaillées">{values.map(x=><span key={x.label}><small>{x.label}</small><b>{x.value}</b></span>)}</button>;
}
export function RacePremiumDialog({title,ticker,accent,onClose,dock,children}:{title:string;ticker:string;accent:string;onClose:()=>void;dock?:React.ReactNode;children:React.ReactNode}){
 const ref=React.useRef<HTMLElement>(null),closeRef=React.useRef(onClose);closeRef.current=onClose;
 React.useEffect(()=>{const prev=document.activeElement as HTMLElement|null;ref.current?.focus();const handle=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();closeRef.current();}if(e.key==="Tab"&&ref.current){const nodes=Array.from(ref.current.querySelectorAll<HTMLElement>("button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),[tabindex='0']"));if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(!first||!last)return;if(e.shiftKey&&(document.activeElement===first||document.activeElement===ref.current)){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}};document.addEventListener("keydown",handle);return()=>{document.removeEventListener("keydown",handle);prev?.focus();};},[]);
 return <div className="msrace-overlay race-premium-overlay" onClick={onClose}><section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="msrace-modal race-premium-modal" onClick={e=>e.stopPropagation()} style={{"--race-accent":accent} as React.CSSProperties}>
   <div className="race-premium-modal-head"><ShoveFloatingHeader title={title} accent={accent} tickerSrc={ticker} tickerAlt={title} onClose={onClose}/>{dock}</div>
   <div className="race-premium-modal-body">{children}</div>
 </section></div>;
}

export function RacePremiumTeams({players,active,values,onSelect,finished=false}:{players:Player[];active:number;values:{score:React.ReactNode;detail:React.ReactNode}[];onSelect:(i:number)=>void;finished?:boolean}){
 return <div className="race-premium-teams" aria-label="Score des équipes">{["A","B"].map((id,j)=>{
  const members=players.map((p,i)=>({p,i})).filter(({p})=>p.teamId===id);
  const first=members[0], turn=members.find(x=>x.i===active);
  if(!first)return null;
  const color=j?"#53d9f9":"#f6c256";
  return <button type="button" key={id} onClick={()=>onSelect((turn||first).i)} className={!finished&&turn?"is-active":""} style={{"--team-color":color} as React.CSSProperties}><span className="race-team-members">{members.map(({p,i})=><span key={p.id}><ProfileAvatar profile={p} size={36} showStars={false} ringColor={!finished&&i===active?color:"#596477"}/><small>{p.name}</small></span>)}</span><span className="race-team-score"><small>ÉQUIPE {j+1}</small><strong>{values[first.i]?.score}</strong><small>{values[first.i]?.detail}</small></span></button>;
 })}</div>;
}
