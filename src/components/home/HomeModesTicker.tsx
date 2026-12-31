import React from "react";
import { DARTS_GAMES } from "../../games/dartsGameRegistry";
import { resolveDartsHomeEntry } from "../../games/dartsGameEntry";
import { filterDartsGamesForCurrentRuntime } from "../../config/androidStoreV1";
import { useLang } from "../../contexts/LangContext";
import { pickLegacyLocalizedText } from "../../i18n/legacyLocalizedText";
import {getTicker} from "../../lib/tickers";
import {modeAction,type HomeAction} from "./homeActions";
import {HomeNavigation} from "./HomeInfoAction";
import {ESPORTS_GAMES} from "../../esports/catalog";
import {getEsportsCoverCandidates} from "../../esports/coverArt";
import {selectEsportsGame} from "../../esports/store";
import {contentPackAssetUrl} from "../../lib/contentPacks";
import gamesImage from "../../assets/tickers/ticker_menu_games_fr.png";
const images = import.meta.glob("../../assets/tickers/*.{png,webp,jpg,jpeg,svg}",{eager:true,import:"default"}) as Record<string,string>;
const logos=import.meta.glob("../../assets/games/logo-*.webp",{eager:true,import:"default"}) as Record<string,string>;
const sportLogo:Record<string,string>={babyfoot:"babyfoot",petanque:"petanque",pingpong:"pingpong",molkky:"molkky",running:"running-performance",fit:"fit-performance",esports:"esports"};
const sportModes: Record<string,string[]> = {
 bowling:["bowling_classic","bowling_no_tap_8","bowling_no_tap_9","bowling_baker","bowling_handicap"],axethrowing:["axethrowing_sport"],
 tossit:["tossit_classic","tossit_rainbow","tossit_reach","tossit_battle","tossit_conquest","tossit_sniper","tossit_river","tossit_speed","tossit_target","tossit_bottle","tossit_thief_cop","tossit_goalkeeper","tossit_cornhole","tossit_football_pitch","tossit_chores"],
 dicegame:["dice_421","dice_yams","dice_farkle","dice_10k","dice_poker","dice_duel","dice_race"],
 foot:["foot_penalty","foot_1v1","foot_2v2","foot_3v3","foot_5v5","foot_7v7","foot_8v8","foot_11v11"],
 babyfoot:["babyfoot_1v1","babyfoot_2v2","babyfoot_2v1"],petanque:["petanque_1v1","petanque_2v2","petanque_3v3","petanque_4v4","petanque_free_for_all"],
 pingpong:["pingpong_match_1v1","pingpong_match_2v2","pingpong_match_2v1","pingpong_tournante","pingpong_training"],molkky:["molkky_classic","molkky_rapide","molkky_custom"],
 running:["running_free","running_easy","running_intervals","running_long","running_pacer"],fit:["fit_free","fit_push","fit_pull","fit_legs","fit_full"]
};
type Entry={id:string;label:string;asset:string;target:HomeAction};
export default function HomeModesTicker({sport,go,compact=false}:{sport:string;go:(route:any,params?:any)=>void;compact?:boolean}){
 const {lang}=useLang();
 const homeNav=React.useContext(HomeNavigation);
 const desktopImageOnly=homeNav?.desktopFooter===true&&!compact;
 const portraitImageOnly=homeNav?.portrait===true&&!compact;
 const artworkOnly=desktopImageOnly||portraitImageOnly;
 const [failedArtwork,setFailedArtwork]=React.useState<ReadonlySet<string>>(()=>new Set());
 const pool=React.useMemo(()=>{
  const lookup=(id:string)=>{for(const key of [id+"_"+(lang==="fr"?"fr":lang==="es"?"es":"en"),id+"_en",id,id+"_fr"]){const path=Object.keys(images).find(p=>["ticker_"+key,key].includes(p.split("/").pop()!.replace(/\.[^.]+$/,"")));if(path)return images[path];}return undefined;};
  let entries:Entry[];
  if(sport==="darts"){
   entries=filterDartsGamesForCurrentRuntime(DARTS_GAMES).filter(g=>g.ready).flatMap(g=>{
    const route=resolveDartsHomeEntry(g,g.label); if(!route)return [];
    const asset=({fifty_one_by_five:"51_by_5",mario_kart:"darts_racer",ptit_hun:"ptit_1",training_super_bull:"super_bull"} as Record<string,string>)[g.id]||g.id;
    return [{id:g.id,label:g.label,asset,target:{...route,label:"mode",image:asset}}];
   });
  }else if(sport==="esports"){
   entries=ESPORTS_GAMES.map(game=>({id:game.id,label:game.name,asset:getEsportsCoverCandidates(game)[0]||"",target:{tab:"esports_rooms",label:"mode",image:"menu_games"}}));
  }else{
   entries=(sportModes[sport]||[]).flatMap(id=>{const target=modeAction(sport,id);if(!target)return [];
    return [{id,label:id.replace(new RegExp("^"+sport+"_"),"").replace(/^match_/,"").replace(/_/g," ").toUpperCase(),asset:target.image,target}];
   });
  }
  const logo=logos[`../../assets/games/logo-${sportLogo[sport]}.webp`];
  return entries.map(g=>{
   const artwork=(sport==="esports"?g.asset:sport==="fit"?contentPackAssetUrl("fit-awena",`tickers/${g.id.slice(4)}-awena.webp`):lookup(g.asset))||(sport==="foot"?getTicker(g.asset,lang):undefined);
   return {...g,src:artwork||logo,hasModeArtwork:!!artwork};
  }).filter(g=>g.src);
 },[sport,lang]);
 const [index,setIndex]=React.useState(0);
 const [held,setHeld]=React.useState(false);
 React.useEffect(()=>{setIndex(0);},[pool,compact]);
 React.useEffect(()=>{if(pool.length<2 || (compact&&held))return;const id=window.setInterval(()=>{if(!document.hidden)setIndex(i=>compact?(i+1)%pool.length:(i+1+Math.floor(Math.random()*(pool.length-1)))%pool.length);},2600);return()=>window.clearInterval(id);},[pool,compact,held]);
 const current=pool[index%pool.length];
 const renderMode=(current:(typeof pool)[number]|undefined,key:string)=>{
  const label=current?.label||pickLegacyLocalizedText(lang,"Voir les jeux","View games","Ver juegos");
  const fallback=logos[`../../assets/games/logo-${sportLogo[sport]}.webp`]||gamesImage;
  const source=current?.src;
  const failed=!!source&&failedArtwork.has(source);
  const imageOnly=artworkOnly&&!!current?.hasModeArtwork&&!failed;
  return <button key={key} type="button" className={`mss-p9-mode${imageOnly?" mss-p15-mode-image-only":""}`} aria-label={label} title={label} onClick={()=>{if(!current){go("games");return;}if(sport==="esports")selectEsportsGame(current.id);go(current.target.tab,current.target.params);}}>
    <img key={current?.id||sport} onError={e=>{
      if(artworkOnly&&source&&!failed)setFailedArtwork(previous=>new Set([...previous,source]));
      if(e.currentTarget.getAttribute("src")!==fallback)e.currentTarget.src=fallback;
    }} src={artworkOnly&&failed?fallback:source||fallback} alt="" draggable={false}/>
    {!imageOnly&&<span>{label} <b aria-hidden="true">›</b></span>}
  </button>;
 };
 if(!compact)return renderMode(current,"mode");
 const entries=pool.length?Array.from({length:Math.min(3,pool.length)},(_,i)=>pool[(index+i)%pool.length]):[undefined];
 return <div className="mss-p11-mode-list" onPointerDown={()=>setHeld(true)} onPointerUp={()=>setHeld(false)} onPointerCancel={()=>setHeld(false)} onPointerLeave={()=>setHeld(false)} onFocusCapture={()=>setHeld(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setHeld(false);}} aria-label={pickLegacyLocalizedText(lang,"Modes de jeu","Game modes","Modos de juego")}>{entries.map((entry,i)=>renderMode(entry,entry?.id||String(i)))}</div>;
}
