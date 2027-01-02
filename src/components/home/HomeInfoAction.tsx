import React from "react";
import {useLang} from "../../contexts/LangContext";
import {pickLegacyLocalizedText} from "../../i18n/legacyLocalizedText";
import {getTicker} from "../../lib/tickers";
import statsImage from "../../assets/tickers/ticker_statistics_center_universal.webp";
import historyFr from "../../assets/tickers/ticker_historique.png";
import historyEn from "../../assets/tickers/ticker_history.png";
import trainingFr from "../../assets/tickers/ticker_training_center_fr.webp";
import trainingEn from "../../assets/tickers/ticker_training_center_en.webp";
import clockImage from "../../assets/tickers/ticker_tour_horloge.png";
import trainingStatsImage from "../../assets/tickers/ticker_menu_training_fr.png";
import competitionsImage from "../../assets/tickers/ticker_competitions.png";
import gamesImage from "../../assets/tickers/ticker_menu_games_fr.png";
import {homeInfoAction, type HomeAction} from "./homeActions";

export const HomeNavigation = React.createContext<{sport:string;compact?:boolean;desktopFooter?:boolean;portrait?:boolean;go:(tab:any,params?:any)=>void}|null>(null);
const labels:Record<string,[string,string,string]> = {
  stats:["Voir les statistiques","View statistics","Ver estadísticas"],
  history:["Voir l’historique","View history","Ver historial"],
  onlineStats:["Stats en ligne","Online statistics","Estadísticas en línea"],
  online:["Jouer en ligne","Play online","Jugar en línea"],
  training:["S’entraîner","Training","Entrenar"],
  trainingStats:["Stats training","Training statistics","Estadísticas de entrenamiento"],
  mode:["Ouvrir le mode","Open game mode","Abrir modo"],
  competitions:["Voir les compétitions","View competitions","Ver competiciones"],
  games:["Voir les jeux","View games","Ver juegos"],
  match:["Ouvrir le match","Open match","Abrir partido"],
  agenda:["Voir l’agenda","View calendar","Ver agenda"],
  routes:["Voir les parcours","View routes","Ver rutas"],
  plan:["Voir le programme","View plan","Ver programa"],
};
export function HomeInfoAction({id,profileId,destination,image}:{id:string;profileId?:string|null;destination?:HomeAction;image?:string}){
  const nav=React.useContext(HomeNavigation);
  const {lang}=useLang();
  if(!nav)return null;
  const target=destination??homeInfoAction(nav.sport,id,profileId);
  const label=pickLegacyLocalizedText(lang,...(labels[target.label]??["Voir les jeux","View games","Ver juegos"] as [string,string,string]));
  const src=getTicker(target.image,lang)|| (target.label === "mode" ? image : undefined)|| (target.label === "stats" || target.label === "onlineStats" ? statsImage : gamesImage);
  // Desktop Home uses the destination page's real ticker, not the
  // contextual mode artwork (e.g. X01 records still open Statistics Center).
  const desktopTicker = ({
    stats: statsImage,
    onlineStats: statsImage,
    history: lang === "fr" ? historyFr : historyEn,
    training: target.tab === "training_clock" ? clockImage : target.tab === "pingpong_config" ? src : lang === "fr" ? trainingFr : trainingEn,
    trainingStats: lang === "fr" ? trainingStatsImage : trainingEn,
    competitions: competitionsImage,
    games: gamesImage,
    agenda: getTicker("agenda",lang) || src,
    online: getTicker("online",lang) || gamesImage,
    routes: src,
    plan: lang === "fr" ? trainingFr : trainingEn,
  } as Record<string,string>)[target.label] || src;
  // Render exactly one visible image on desktop; never depend on CSS to hide labels.
  if(nav.desktopFooter) return <button type="button" className="mss-p13-footer-ticker" aria-label={label}
    onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}
    onClick={e=>{e.stopPropagation();nav.go(target.tab,target.params);}}>
    <img src={desktopTicker} alt="" draggable={false}/>
  </button>;
  if(nav.portrait && !nav.compact) return <button type="button" className="mss-p17-portrait-ticker" aria-label={label} title={label}
    onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}
    onClick={e=>{e.stopPropagation();nav.go(target.tab,target.params);}}>
    <img src={desktopTicker} alt="" draggable={false}/>
  </button>;
  if(!nav.compact) return <button type="button" className="mss-p20-landscape-ticker" aria-label={label} title={label}
    onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}
    onClick={e=>{e.stopPropagation();nav.go(target.tab,target.params);}}><img src={desktopTicker} alt="" draggable={false}/></button>;
  return <button type="button" className="mss-p9-action" aria-label={label} title={label} onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();nav.go(target.tab,target.params);}}>
    <img className="mss-p9-action-image" src={src} alt="" draggable={false}/><span>{label}</span><span aria-hidden="true">›</span>
  </button>;
}
