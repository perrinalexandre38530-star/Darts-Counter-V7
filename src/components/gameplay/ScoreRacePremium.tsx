import * as React from "react";
import ProfileAvatar from "../ProfileAvatar";
import { BottomNavIcon } from "../BottomNav";
import ShoveFloatingHeader from "../ShoveFloatingHeader";
import "./ScoreRacePremium.css";

type Player={id:string;name:string;avatarDataUrl?:string|null;avatarUrl?:string|null;isBot?:boolean};
type NavIcon=React.ComponentProps<typeof BottomNavIcon>["name"];
export type RaceDockAction={id:string;label:string;icon:NavIcon;run:()=>void;disabled?:boolean};
export function RacePremiumDock({actions,open}:{actions:RaceDockAction[];open?:string|null}){
 return <nav className="race-premium-dock" aria-label="Panneaux de la partie">{actions.map(a=><button type="button" key={a.id} onClick={a.run} disabled={a.disabled} aria-pressed={open===a.id} title={a.label} aria-label={a.label}><span className="race-premium-icon"><BottomNavIcon name={a.icon} size={22}/></span><small>{a.label}</small></button>)}</nav>;
}
export function RacePremiumHero({player,accent,score,unit,objective,detail,progress,ticker,meta,status,onObjective}:{player:Player;accent:string;score:React.ReactNode;unit:string;objective:React.ReactNode;detail:string;progress?:number;ticker:string;meta:string;status?:string;onObjective:()=>void}){
 return <section className="race-premium-hero" style={{"--race-accent":accent} as React.CSSProperties} aria-label="Joueur actif">
  <div className="race-premium-hero-bg" aria-hidden="true"><ProfileAvatar profile={player} size={152} showStars={false}/></div>
  <div className="race-premium-profile">
   <ProfileAvatar profile={player} size={48} showStars={false} ringColor={accent}/>
   <div><small>{player.isBot?"BOT IA":"JOUEUR ACTIF"}</small><b>{player.name}</b></div>
  </div>
  <div className="race-premium-score"><strong>{score}</strong><small>{unit}</small></div>
  <button type="button" className="race-premium-objective" onClick={onObjective} title="Ouvrir les règles et objectifs" style={{backgroundImage:`linear-gradient(180deg,#07101c9c,#070b15ec),url(${ticker})`}}>
   <small>OBJECTIF</small><strong>{objective}</strong><span>{detail}</span><small>{meta}</small>
  </button>
  <div className="race-premium-bottom">{progress!==undefined&&<div className="msrace-progress" aria-label="Progression"><i style={{width:Math.max(0,Math.min(100,progress))+"%"}}/></div>}{status&&<small>{status}</small>}</div>
 </section>;
}
export function RacePremiumRoster({players,active,accent,onSelect,values}:{players:Player[];active:number;accent:string;onSelect:(i:number)=>void;values:{score:React.ReactNode;detail:React.ReactNode}[]}){
 const colors=["#f6c256","#53d9f9","#e88ad9","#75dda0"];
 return <div className="race-premium-roster" style={{"--roster-count":players.length} as React.CSSProperties} aria-label="Participants" data-count={players.length}>
  {players.map((p,i)=><button type="button" key={p.id} className={i===active?"is-active":""} onClick={()=>onSelect(i)} style={{"--player-accent":i===active?accent:colors[i%colors.length]} as React.CSSProperties}>
   <ProfileAvatar profile={p} size={34} showStars={false} ringColor={i===active?accent:colors[i%colors.length]}/>
   <span><b>{p.name}</b><small>{values[i]?.detail}</small></span><strong>{values[i]?.score}</strong>
  </button>)}
 </div>;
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
