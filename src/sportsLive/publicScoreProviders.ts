/** Read-only public/authorized score sources. No headlines or inferred scores. */
export type ScoreDiagnostic={id:string;state:"connected"|"empty"|"unconfigured"|"unavailable"|"unsupported";count:number;detail:string};
export const OPEN_FOOTBALL_LEAGUES=[['fr.1','FR'],['fr.2','FR'],['en.1','GB'],['de.1','DE'],['es.1','ES'],['it.1','IT'],['en.2','GB'],['nl.1','NL'],['pt.1','PT']] as const;
export const SPORTSDB_SPORTS:Record<string,string>={foot:'Soccer',darts:'Darts',pingpong:'Table Tennis',babyfoot:'Table Football',petanque:'Petanque',molkky:'Molkky',esports:'ESports',running:'Athletics',fit:'Fitness',basket:'Basketball',rugby:'Rugby',volleyball:'Volleyball',tennis:'Tennis',badminton:'Badminton'};
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
const score=(v:unknown):number|null=>typeof v==='number'&&Number.isInteger(v)&&v>=0?v:typeof v==='string'&&/^\d+$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):null;
const iso=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)&&Number.isFinite(Date.parse(v))?v:null;
const day=(now:number)=>new Date(now).toISOString().slice(0,10);
function result(id:string,competition:string,playedOn:string,a:string,b:string,x:number,y:number,sourceName:string,sourceUrl:string,extra:any={},winnerA=x>=y){
 const left={name:a,score:x},right={name:b,score:y};
 return {id,competition,playedOn,winner:winnerA?left:right,loser:winnerA?right:left,sourceName,sourceUrl,...extra};
}
export function openFootballRows(body:any,code:string,country:string,season:string,now=Date.now()){
 const competition=text(body?.name); if(!competition||!Array.isArray(body?.matches)) throw Error('format OpenFootball invalide');
 const sourceUrl=`https://github.com/openfootball/football.json/blob/master/${season}/${code}.json`;
 return body.matches.flatMap((m:any)=>{
  const final=Array.isArray(m?.score)?m.score:m?.score?.ft;
  const date=iso(m?.date),a=text(m?.team1),b=text(m?.team2),x=score(final?.[0]),y=score(final?.[1]);
  if(!date||date.slice(0,10)>day(now)||!a||!b||a===b||x===null||y===null)return [];
  return [result(`openfootball-${code}-${season}-${date}-${encodeURIComponent(a)}-${encodeURIComponent(b)}`,competition,date,a,b,x,y,'OpenFootball',sourceUrl,{round:text(m.round)||null,competitionMeta:{countryCode:country,level:"pro",family:"domestic_league",tier:`D${code.endsWith(".2")?2:1}`}})];
 });
}
export function openDotaRows(body:any,now=Date.now()){
 if(!Array.isArray(body))throw Error('format OpenDota invalide');
 return body.flatMap(m=>{
  const a=text(m?.radiant_name),b=text(m?.dire_name),league=text(m?.league_name),x=score(m?.radiant_score),y=score(m?.dire_score);
  const t=Number(m?.start_time)*1000, duration=Number(m?.duration),id=String(m?.match_id??'');
  if(!/^\d+$/.test(id)||!a||!b||a===b||!league||x===null||y===null||typeof m.radiant_win!=='boolean'||!Number.isFinite(t)||t<=0||!Number.isFinite(duration)||duration<=0||t+duration*1000>now)return [];
  return [result(`opendota-${id}`,`Dota 2 · ${league}`,new Date(t).toISOString(),a,b,x,y,'OpenDota',`https://www.opendota.com/matches/${id}`,{round:'Carte · éliminations'},m.radiant_win)];
 });
}
export function sportsDbRows(body:any,expected:string,now=Date.now()){
 if(!body||(!Array.isArray(body.events)&&body.events!==null))throw Error('format TheSportsDB invalide');
 return (body.events||[]).flatMap((m:any)=>{
  if(!m || typeof m!=="object")return [];
  const a=text(m.strHomeTeam),b=text(m.strAwayTeam),league=text(m.strLeague),date=iso(m.dateEvent),id=text(String(m.idEvent??'')),x=score(m.intHomeScore),y=score(m.intAwayScore);
  if(text(m.strSport).toLowerCase()!==expected.toLowerCase()||!a||!b||a===b||!league||!date||date.slice(0,10)>day(now)||!id||x===null||y===null||/yes|true|postponed/i.test(text(m.strPostponed))||! /^(match finished|finished|ft|full time|aet|after extra time|after penalties|pen|awarded)$/i.test(text(m.strStatus)))return [];
  return [result(`sportsdb-${id}`,league,date,a,b,x,y,'TheSportsDB',`https://www.thesportsdb.com/event/${encodeURIComponent(id)}`,{round:m.intRound?String(m.intRound):null})];
 });
}
let openDotaRetryAt=0;
export type ScoreFetch=(url:string,init?:RequestInit)=>Promise<Response>;
export async function collectPublicScores(sport:string,env:{SPORTSDB_API_KEY?:string;OPENDOTA_API_KEY?:string},get:ScoreFetch,now=Date.now(),_existing=0){
 const results:any[]=[],diagnostics:ScoreDiagnostic[]=[];
 async function collect(id:string,requests:Array<{url:string;parse:(b:any)=>any[]}>){
  const settled=await Promise.allSettled(requests.map(async r=>{const response=await get(r.url);if(!response.ok)throw Error(`HTTP ${response.status}`);return r.parse(await response.json());}));
  const valid=settled.filter(s=>s.status==='fulfilled'),rows=valid.flatMap(s=>s.status==='fulfilled'?s.value:[]);results.push(...rows);
  diagnostics.push({id,state:rows.length?'connected':valid.length?'empty':'unavailable',count:rows.length,detail:`${valid.length}/${requests.length} réponses valides${valid.length<requests.length?' · '+settled.filter(s=>s.status==='rejected').map(s=>s.status==='rejected'&&/^HTTP \d+$/.test(String(s.reason?.message))?s.reason.message:'réponse inaccessible/invalide').join(', '):''}`});
 }
 const year=new Date(now).getUTCFullYear(),start=new Date(now).getUTCMonth()>=6?year:year-1;
 const season=(y:number)=>`${y}-${String(y+1).slice(-2)}`;
 const footballRequests=(y:number,leagues:ReadonlyArray<readonly [string,string]>=OPEN_FOOTBALL_LEAGUES)=>leagues.map(([code,country])=>({url:`https://raw.githubusercontent.com/openfootball/football.json/master/${season(y)}/${code}.json`,parse:(b:any)=>openFootballRows(b,code,country,season(y),now)}));
 if(sport==='foot'){await collect('OpenFootball',footballRequests(start));if(!results.length)await collect('OpenFootball (saison précédente)',footballRequests(start-1,OPEN_FOOTBALL_LEAGUES.slice(0,2)));}
 if(sport==='esports'&&now<openDotaRetryAt){diagnostics.push({id:'OpenDota',state:'unavailable',count:0,detail:'HTTP 429 précédent · nouvelle tentative après '+new Date(openDotaRetryAt).toISOString()});}
 else if(sport==='esports'){
  const url=new URL('https://api.opendota.com/api/proMatches');if(env.OPENDOTA_API_KEY)url.searchParams.set('api_key',env.OPENDOTA_API_KEY);
  await collect('OpenDota',[{url:url.toString(),parse:b=>openDotaRows(b,now)}]);
  if(diagnostics.some(d=>d.id==='OpenDota'&&/HTTP 429/.test(d.detail)))openDotaRetryAt=now+15*60*1000;
 }
 const key=String(env.SPORTSDB_API_KEY||'').trim(),label=SPORTSDB_SPORTS[sport];
 if(label&&key&&/^[a-zA-Z0-9_-]+$/.test(key)){
  // Ask the provider for its own supported sports before querying; no cross-sport fallback.
  try {const response=await get(`https://www.thesportsdb.com/api/v1/json/${key}/all_sports.php`);if(!response.ok)throw Error(`HTTP ${response.status}`);const body:any=await response.json();if(!Array.isArray(body.sports))throw Error('format invalide');
   const actual=body.sports.find((v:any)=>text(v.strSport).toLowerCase()===label.toLowerCase());
   if(!actual)diagnostics.push({id:'TheSportsDB',state:'unsupported',count:0,detail:'Discipline absente du catalogue accessible avec cette clé.'});
   else await collect('TheSportsDB',[-3,-2,-1,0].map(offset=>({url:`https://www.thesportsdb.com/api/v1/json/${key}/eventsday.php?d=${day(now+offset*86400000)}&s=${encodeURIComponent(actual.strSport)}`,parse:b=>sportsDbRows(b,actual.strSport,now)})));
  }catch(e:any){diagnostics.push({id:'TheSportsDB',state:'unavailable',count:0,detail:/^HTTP \d+$/.test(String(e?.message))?e.message:'Catalogue inaccessible/invalide.'});}
 }else if(label&&!key)diagnostics.push({id:'TheSportsDB',state:'unconfigured',count:0,detail:'SPORTSDB_API_KEY non configurée ; couverture dépendante du forfait.'});
 return {results,diagnostics};
}


// OpenFootball files are public-domain season files. Historical searches must not
// depend on football-data.org credentials or on a previous R2 collection.
export async function collectOpenFootballHistory(filters:{year:string;country:string;source:string},cursor:string,get:ScoreFetch,now=Date.now()){
 const current=new Date(now).getUTCFullYear(),year=Number(filters.year||current);
 const out={results:[] as any[],nextCursor:null as string|null,state:'directory',detail:'Recherche OpenFootball non demandée.',warnings:[] as string[]};
 if(filters.source&&!('openfootball'.includes(filters.source.toLowerCase().trim())))return out;
 if(!Number.isInteger(year)||year<1970||year>current||cursor&&cursor!==`of:${year}:previous`)return out;
 const leagues=OPEN_FOOTBALL_LEAGUES.filter(([,country])=>!filters.country||filters.country===country);
 if(!leagues.length)return out;
 // When no explicit year, query the season in progress, then its predecessor.
 const start=filters.year?year:(new Date(now).getUTCMonth()>=6?year:year-1);
 const y=cursor?start-1:start;
 const season=`${y}-${String(y+1).slice(-2)}`;
 const settled=await Promise.allSettled(leagues.map(async ([code,country])=>{
   const response=await get(`https://raw.githubusercontent.com/openfootball/football.json/master/${season}/${code}.json`);
   if(!response.ok)throw Error(`HTTP ${response.status}`);
   return openFootballRows(await response.json(),code,country,season,now);
 }));
 const valid=settled.filter(r=>r.status==='fulfilled');
 const results=valid.flatMap(r=>r.status==='fulfilled'?r.value:[]);
 return {...out,results,nextCursor:cursor?null:`of:${year}:previous`,state:results.length?'connected':valid.length?'directory':'unavailable',detail:`OpenFootball ${season} : ${valid.length}/${leagues.length} fichiers accessibles, ${results.length} scores avant filtrage.`,warnings:valid.length===leagues.length?[]:['OpenFootball : certains fichiers de cette saison sont absents ou inaccessibles.']};
}
