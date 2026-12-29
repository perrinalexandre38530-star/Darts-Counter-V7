import React from "react";
import {axeAllowed,axeCalls,type AxeGame} from "../../engine/axe/axeEngine";
/** Score entry for physical throws, not a simulator or physical adjudicator. */
export default function AxeTarget({game,call,onCall,onScore,disabled,fr}:{game:AxeGame;call:number|undefined;onCall:(n:number|undefined)=>void;onScore:(n:number,drop?:boolean)=>void;disabled:boolean;fr:boolean}){
 const legal=axeAllowed(game,game.throws.length,call),calls=axeCalls(game),watl=game.variant==="watl",iatf=game.variant==="iatf";
 const rings=iatf?[1,3,5]:[1,2,3,4,5,6];
 const key=(n:number,label?:string)=> <button type="button" disabled={disabled||!legal.includes(n)} onClick={()=>onScore(n)}>{label??n}</button>;
 return <div className="axe-physical-target">
 {game.variant&&<div className="axe-callbar"><button disabled={disabled||!axeAllowed(game).length} aria-pressed={call===undefined} onClick={()=>onCall(undefined)}>{fr?"POINTS":"POINTS"}</button>{calls.map(c=><button key={c} disabled={disabled} aria-pressed={call===c} onClick={()=>onCall(c)}>{watl?"K":"C"}{c+1}</button>)}</div>}
 <div className="axe-target-board" role="group" aria-label={fr?"Cible schématique de saisie":"Schematic scoring target"}>
 {rings.map((n,i)=><button type="button" key={n} className="axe-target-ring" disabled={disabled||!legal.includes(n)} style={{width:(86-i*(iatf?27:13))+"%",height:(86-i*(iatf?27:13))+"%",background:iatf?["#31557c","#b84440","#23252c"][i]:["#bb966d","#ddbd8c","#96744f","#d5a77b","#bf5a45","#722b2e"][i],zIndex:i+1}} onClick={()=>onScore(n)} aria-label={String(n)}><span>{n}</span></button>)}
 {watl&&[[34,34],[66,34],[34,66],[66,66]].map(([x,y],i)=><React.Fragment key={i}><button type="button" className="axe-target-outer axe-target-outer-five" style={{left:x+"%",top:y+"%"}} disabled={disabled||!legal.includes(5)} onClick={()=>onScore(5)} aria-label="5">5</button><button type="button" className="axe-target-outer axe-target-outer-six" style={{left:x+"%",top:y+"%"}} disabled={disabled||!legal.includes(6)} onClick={()=>onScore(6)} aria-label="Bullseye 6">6</button></React.Fragment>)}
 {(watl||iatf)&&Array.from({length:watl?4:2},(_,i)=><button type="button" className="axe-target-kill" key={i} style={{left:(i===0||i===3?15:85)+"%",top:(i<2?15:85)+"%"}} disabled={disabled||!calls.includes(i)} aria-pressed={call===i} onClick={()=>onCall(i)}>{watl?"K":"C"}{i+1}</button>)}
 </div>
 <div className="axe-target-values">{legal.map(n=><React.Fragment key={n}>{key(n,n===0?(fr?"0 · RATÉ":"0 · MISS"):undefined)}</React.Fragment>)}{watl&&legal.includes(0)&&<button disabled={disabled} onClick={()=>onScore(0,true)}>{fr?"CHUTE":"DROP"}</button>}</div>
 {watl&&call!==undefined&&<small>{fr?"Killshot annoncé · saisir 7, 8 ou 0":"Killshot called · enter 7, 8 or 0"}</small>}
 {iatf&&call!==undefined&&<small>{fr?"Clutch annoncé · saisir 7 ou 0":"Clutch called · enter 7 or 0"}</small>}
 </div>;
}
