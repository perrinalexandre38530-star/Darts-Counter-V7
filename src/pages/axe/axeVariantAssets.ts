import fr from "../../assets/tickers/ticker_axethrowing_sport_fr.webp";
import en from "../../assets/tickers/ticker_axethrowing_sport_en.webp";
import wFr from "../../assets/tickers/ticker_axe_watl_fr.webp";
import wEn from "../../assets/tickers/ticker_axe_watl_en.webp";
import iFr from "../../assets/tickers/ticker_axe_iatf_fr.webp";
import iEn from "../../assets/tickers/ticker_axe_iatf_en.webp";
import {axeVariant} from "../../engine/axe/axeEngine";
export function axeTicker(v:unknown,french:boolean){return axeVariant(v)==="watl"?(french?wFr:wEn):axeVariant(v)==="iatf"?(french?iFr:iEn):french?fr:en;}
