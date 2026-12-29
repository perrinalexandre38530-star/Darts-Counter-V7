import React from "react";
import {useLang} from "../../contexts/LangContext";
import {pickLegacyLocalizedText} from "../../i18n/legacyLocalizedText";
import {getTicker} from "../../lib/tickers";
import statsImage from "../../assets/tickers/ticker_statistics_center_universal.webp";
import {homeInfoAction, type HomeAction} from "./homeActions";

export const HomeNavigation = React.createContext<{sport:string;compact?:boolean;go:(tab:any,params?:any)=>void}|null>(null);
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
  const src=getTicker(target.image,lang)||image||statsImage;
  return <button type="button" className="mss-p9-action" title={label} onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();nav.go(target.tab,target.params);}}>
    <img src={src} alt="" draggable={false}/><span>{label}</span><span aria-hidden="true">›</span>
  </button>;
}
