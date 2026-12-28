import type { BowlingVariant } from "../../engine/bowling/bowlingEngine";
import classicFr from "../../assets/tickers/ticker_bowling_classic_fr.webp";
import classicEn from "../../assets/tickers/ticker_bowling_classic_en.webp";
import n9Fr from "../../assets/tickers/ticker_bowling_no_tap_9_fr.webp";
import n9En from "../../assets/tickers/ticker_bowling_no_tap_9_en.webp";
import n8Fr from "../../assets/tickers/ticker_bowling_no_tap_8_fr.webp";
import n8En from "../../assets/tickers/ticker_bowling_no_tap_8_en.webp";
import bakerFr from "../../assets/tickers/ticker_bowling_baker_fr.webp";
import bakerEn from "../../assets/tickers/ticker_bowling_baker_en.webp";
import handicapFr from "../../assets/tickers/ticker_bowling_handicap_fr.webp";
import handicapEn from "../../assets/tickers/ticker_bowling_handicap_en.webp";
const images:Record<BowlingVariant,readonly [string,string]>={classic:[classicFr,classicEn],"no-tap-9":[n9Fr,n9En],"no-tap-8":[n8Fr,n8En],baker:[bakerFr,bakerEn],handicap:[handicapFr,handicapEn]};
export function variantTicker(variant:BowlingVariant,fr:boolean){return images[variant][fr?0:1];}
