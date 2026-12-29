import {type BowlingDrill} from "../../engine/bowling/bowlingTraining";
const assets=import.meta.glob("../../assets/tickers/ticker_bowling_practice_*.webp",{eager:true,query:"?url",import:"default"}) as Record<string,string>;
export function practiceTicker(drill:BowlingDrill|"training",fr:boolean){
 return assets[`../../assets/tickers/ticker_bowling_practice_${drill}_${fr?"fr":"en"}.webp`];
}
