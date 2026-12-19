import * as React from "react";
import { MssQuickChoices } from "./MssQuickClassicControls";
import { CHECKOUT_TARGETS, type Checkout170Options } from "../../lib/scoreRace/checkout170";
export default function Checkout170Controls({value,onChange}:{value:Checkout170Options;onChange:(v:Checkout170Options)=>void}){
 return <>
  <MssQuickChoices label="170 à fermer pour gagner" options={CHECKOUT_TARGETS.map(value=>({value,label:String(value)}))} value={value.target} onChange={target=>onChange({...value,target})} compact/>
  <strong>DOUBLE OUT (DO) · obligatoire</strong>
  <MssQuickChoices label="Après une fermeture" options={[{value:true,label:"CONTINUER LA VOLÉE"},{value:false,label:"TOUR SUIVANT"}]} value={value.carry} onChange={carry=>onChange({...value,carry})}/>
  <small>Chaque joueur descend de 170 à 0, puis recommence à 170. Le premier à fermer le nombre choisi gagne. En cas de bust, le 170 en cours revient à son reste de début de volée (les fermetures précédentes restent acquises).</small>
  <section data-mss-native-start-order><strong>ORDRE À LA BULLE</strong><small style={{display:"block"}}>Lancer physique à la bulle, puis classement dans le sélecteur d'ordre MSS. Le même ordre est conservé pendant toute la partie.</small></section>
 </>
}
