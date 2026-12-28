import React from "react";
import BackDot from "../../components/BackDot";
import logo from "../../assets/games/logo-bowling.webp";
import tickerFr from "../../assets/tickers/ticker_bowling_sport_fr.webp";
import tickerEn from "../../assets/tickers/ticker_bowling_sport_en.webp";
import "./bowlingMenus.css";

/** Keep the original ticker lettering as image artwork, centred independently of the logo and BackDot. */
export default function BowlingSportHeader({fr, onBack}:{fr:boolean;onBack?:()=>void}){
  return <header className="bowling-sport-header">
    <img className="bowling-sport-header-logo" src={logo} alt="" draggable={false}/>
    <div role="img" aria-label="BOWLING SCORING" className="bowling-sport-header-title" style={{backgroundImage:`url(${fr?tickerFr:tickerEn})`}}/>
    {onBack&&<div className="bowling-sport-header-back"><BackDot onClick={onBack}/></div>}
  </header>;
}
