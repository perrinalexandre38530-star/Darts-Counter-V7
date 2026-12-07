import type { SportLiveSource } from "./types";
export const sourceTextKey=(v:unknown)=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const aliases:Record<string,string>={dctv:"dartconnect", "dartconnect tv":"dartconnect", "professional darts corporation":"pdc", "world darts federation":"wdf", "modus super series":"modus", "the sports db":"thesportsdb", "tabletennisapi":"table tennis api", "itsf coral":"itsf", "itsf results coral":"itsf", "international table soccer federation":"itsf", "federation francaise de darts":"ffd", "tournament app":"tournament app", "kickertool":"tournament app", "n01darts":"n01"};
const canonical=(s:unknown)=>aliases[sourceTextKey(s)]||sourceTextKey(s);
export function sourceMatches(actual:unknown,requested:unknown){
 const a=canonical(actual),b=canonical(requested);return !b||!!a&&(a===b||(` ${a} `).includes(` ${b} `));
}
export function sourceResultsKey(source:Pick<SportLiveSource,"id"|"name"|"shortName">){
 if(source.id==="dartconnect"||/^dctv$/i.test(source.shortName||""))return "DartConnect";
 if(source.id==="babyfoot-itsf-results")return "ITSF";
 return (source.shortName||source.name).trim().slice(0,70);
}
