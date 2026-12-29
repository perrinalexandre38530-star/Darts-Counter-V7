/** Reject explicit cross-discipline records, including legacy archives. No inference of scores. */
const normalize=(v:unknown)=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const terms:Record<string,RegExp>={
 darts:/\b(darts?|flechettes?|dartconnect|dartup|dartsapi|pdc|wdf|modus superseries|n01|n01darts)\b/,
 petanque:/\b(petanque|fipjp|ffpjp|boulipedia|boulistenaute)\b/,
 pingpong:/\b(table tennis|tennis de table|ping[- ]?pong|ittf|wtt|fftt|tabletennisapi|pongiq)\b/,
 babyfoot:/\b(baby[- ]?foot|table (soccer|football)|foosball|itsf|ffft|tablesoccer)\b/,
 molkky:/\b(molkky|molkki)\b/,
 foot:/\b(football|soccer|fifa|uefa|openfootball|bundesliga|premier league|ligue [12]|laliga|la liga|serie a|eredivisie|primeira liga|champions league|europa league|coupe de france|psg|paris saint[- ]germain)\b/,
 esports:/\b(e[- ]?sports?|dota ?2|opendota|counter[- ]strike|valorant|liquipedia|league of legends)\b/,
 running:/\b(running|marathon|course a pied|athletics|athletisme|trail running|parkrun)\b/,
 fit:/\b(fitness|crossfit|hyrox|bodybuilding|powerlifting)\b/,
 bowling:/\b(bowling|tenpin|ten-pin|pba|ffbsq|etbf|usbc)\b/, axethrowing:/\b(axe throwing|axe-throwing|axethrowing|lancer de haches?|watl|iatf)\b/, tossit:/\btossit\b/, dicegame:/\b(dice game|jeux? de des|yahtzee)\b/,
};
const aliases:Record<string,string>={soccer:'foot',football:'foot','table tennis':'pingpong','table football':'babyfoot','table soccer':'babyfoot',foosball:'babyfoot',fitness:'fit',athletics:'running',dice:'dicegame','dice game':'dicegame','ping pong':'pingpong','ping-pong':'pingpong','tennis de table':'pingpong','baby-foot':'babyfoot','e-sport':'esports','e-sports':'esports','flechettes':'darts','course a pied':'running'};
function signals(v:string){const s=normalize(v);const out=Object.keys(terms).filter(k=>terms[k].test(s));
 // Table football is not association football; remove the ambiguous phrase before testing.
 if(out.includes('babyfoot')&&!terms.foot.test(s.replace(/table (soccer|football)|baby[- ]?foot/g,'')))return out.filter(k=>k!=='foot');
 return out;
}
export function belongsToSport(row:any,sport:string,editorial=false):boolean{
 if(!row||typeof row!=='object')return false;
 const scopedId=String(row.id||"").match(/^(?:tournamentapp|published)-(darts|petanque|babyfoot|pingpong)-/);
 if(scopedId&&scopedId[1]!==sport)return false;
 const rawSport=row.raw?.strSport??row.raw?.sport??row.sport;
 if(typeof rawSport==='string'&&rawSport.trim()){
  const val=normalize(rawSport);const canonical=aliases[val]??val;
  if(Object.keys(terms).includes(canonical)&&canonical!==sport)return false;
  if(!Object.keys(terms).includes(canonical)){const identified=signals(val);if(!identified.includes(sport))return false;}
 }
 const provenance=signals(`${row.sourceName??''} ${row.sourceUrl??''}`);
 const content=signals(`${row.competition??''} ${row.title??''}`);
 // A known contradictory provider must never be shown in a different sport.
 if(provenance.length&&!provenance.includes(sport))return false;
 if(content.length&&!content.includes(sport))return false;
 if(editorial&&content.some(k=>k!==sport))return false;
 // A search hit or article needs positive evidence; neutral headlines are not scores.
 return !editorial||content.includes(sport)||signals(`${row.sourceName??''} ${row.sourceUrl??''}`).includes(sport);
}
export function scopeSportPayload<T extends Record<string,any>>(payload:T,sport:string):T{
 const scoped:any={...payload};
 for(const field of ['results','live','fixtures','events','news'])if(Array.isArray(payload[field]))scoped[field]=payload[field].filter((r:any)=>belongsToSport(r,sport,field==='news'));
 if(Array.isArray(payload.competitionIndex))scoped.competitionIndex=payload.competitionIndex.filter((r:any)=>belongsToSport({...r,competition:r.name},sport));
 return scoped;
}
