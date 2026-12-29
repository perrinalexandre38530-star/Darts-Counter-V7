import React from "react";
import { DARTS_GAMES } from "../../games/dartsGameRegistry";
import { filterDartsGamesForCurrentRuntime } from "../../config/androidStoreV1";
import { useLang } from "../../contexts/LangContext";
const images = import.meta.glob("../../assets/tickers/*.{png,webp,jpg,jpeg,svg}",{eager:true,import:"default"}) as Record<string,string>;
const sportModes: Record<string,string[]> = {bowling:["bowling_classic","bowling_no_tap_8","bowling_no_tap_9","bowling_baker","bowling_handicap"],axethrowing:["axethrowing_sport"],tossit:["tossit_classic","tossit_rainbow","tossit_reach","tossit_battle","tossit_conquest","tossit_sniper","tossit_river","tossit_speed","tossit_target","tossit_bottle","tossit_thief_cop","tossit_goalkeeper","tossit_cornhole","tossit_football_pitch","tossit_chores"],dicegame:["dice_421","dice_yams","dice_farkle","dice_10k","dice_poker","dice_duel","dice_race"],foot:["football"]};
export default function HomeModesTicker({sport,go}:{sport:string;go:(route:any,params?:any)=>void}){
 const {lang}=useLang();
 const pool=React.useMemo(()=>{
  const lookup=(id:string)=>{for(const key of [id+"_"+(lang==="fr"?"fr":lang==="es"?"es":"en"),id+"_en",id,id+"_fr"]){const path=Object.keys(images).find(p=>["ticker_"+key,key].includes(p.split("/").pop()!.replace(/\.[^.]+$/,"")));if(path)return images[path];}return undefined;};
  const entries=sport==="darts"?filterDartsGamesForCurrentRuntime(DARTS_GAMES).filter(g=>g.ready).map(g=>({id:g.id,label:g.label,category:g.category,asset:({fifty_one_by_five:"51_by_5",mario_kart:"darts_racer",ptit_hun:"ptit_1"} as Record<string,string>)[g.id]||g.id})): (sportModes[sport]||[]).map(id=>({id,label:id.replace(/_/g," "),category:undefined,asset:id}));
  return entries.map(g=>({...g,src:lookup(g.asset)})).filter(g=>g.src);
 },[sport,lang]);
 const [index,setIndex]=React.useState(0);
 React.useEffect(()=>{setIndex(0);if(pool.length<2)return;const id=window.setInterval(()=>{if(!document.hidden)setIndex(i=>(i+1+Math.floor(Math.random()*(pool.length-1)))%pool.length);},2600);return()=>window.clearInterval(id);},[pool]);
 const current=pool[index%pool.length];
 return <button type="button" aria-label={current?.label||"Games"} onClick={()=>go("games",sport==="darts"?{gamesView:"all",gamesCategory:current?.category}:undefined)}>{current?.src?<img src={current.src} alt={current.label}/>:<strong>{lang==="fr"?"MODES DE JEUX":lang==="es"?"MODOS DE JUEGO":"GAME MODES"}</strong>}</button>;
}
