/** Read-only tournament score adapters. No public page scraping, no credential forwarding,
 * no inference of a score or discipline from the title of a competition.
 * n01: https://api.n01darts.com/api/v1/n01_api_manual_en.html
 * PongIQ: https://www.pongiq.app/developers
 * Tournament.app: https://tournament.app/manual/api/
 */
import type { DartsLiveResult, DartsLivePlayer, DartsCompetitionMeta } from "../dartsLive/types";
import type { ScoreDiagnostic, ScoreFetch } from "./publicScoreProviders";
import { cleanLiveText } from "./liveDataQuality";
import { sourceMatches } from "./sourceResultsKey";

type Filters = {source?:string;year?:string;competition?:string;q?:string;country?:string;level?:string};
type Collection = {results:DartsLiveResult[];diagnostics:ScoreDiagnostic[];nextCursor:string|null};
export type TournamentScoreEnv = {TOURNAMENT_APP_TARGETS_JSON?:string;TOURNAMENT_APP_DARTS_KEY?:string;TOURNAMENT_APP_PETANQUE_KEY?:string;TOURNAMENT_APP_BABYFOOT_KEY?:string;TOURNAMENT_APP_PINGPONG_KEY?:string};
const N01="https://api.n01darts.com/api/v1";
const PONGIQ="https://www.pongiq.app";
const TIO="https://api.tournament.io/v1/public";
const TIO_KEYS={darts:"TOURNAMENT_APP_DARTS_KEY",petanque:"TOURNAMENT_APP_PETANQUE_KEY",babyfoot:"TOURNAMENT_APP_BABYFOOT_KEY",pingpong:"TOURNAMENT_APP_PINGPONG_KEY"} as const;
const TIO_SPORTS={darts:"darts",petanque:"petanque",babyfoot:"table_soccer",pingpong:"table_tennis"} as const;
const text=(v:unknown)=>typeof v==="string"?cleanLiveText(v).slice(0,200):"";
const identifier=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/.test(v)?v:"";
const score=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=100000;
const date=(v:unknown,now:number)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v))&&Date.parse(v)<=now?new Date(v).toISOString():null;
const seconds=(v:unknown,now:number)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<=now/1000?new Date(v*1000).toISOString():null;
const list=(v:unknown):any[]=>Array.isArray(v)?v:[];
const matchLevel=(v:unknown):DartsCompetitionMeta["level"]=>["elite","pro","semi_pro","amateur","grassroots","mixed"].includes(String(v))?v as DartsCompetitionMeta["level"]:undefined;
function metadata(v:any):DartsCompetitionMeta {
 const code=typeof v?.countryCode==="string"&&/^[A-Z]{2}$/.test(v.countryCode)?v.countryCode:undefined;
 return { ...(code?{countryCode:code}:{}), ...(matchLevel(v?.level)?{level:matchLevel(v.level)}:{}), ...(text(v?.regionLabel)?{regionLabel:text(v.regionLabel)}:{}), ...(text(v?.tier)?{tier:text(v.tier)}:{}) };
}
function result(id:string,sport:string,competition:string,playedOn:string,round:string,a:DartsLivePlayer,b:DartsLivePlayer,sourceName:string,sourceUrl:string,competitionMeta:DartsCompetitionMeta={}):DartsLiveResult {
 const swap=(b.score??0)>(a.score??0);
 return {id,competition,playedOn,round,winner:swap?b:a,loser:swap?a:b,sourceName,sourceUrl,competitionMeta,raw:{sport}};
}
function distinct(a:DartsLivePlayer,b:DartsLivePlayer) {return !!a.name&&!!b.name&&(a.id&&b.id?a.id!==b.id:a.name!==b.name);}
function normalize(v:unknown){return String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();}
function matches(row:DartsLiveResult,f:Filters){
 if(f.source&&!sourceMatches(row.sourceName,f.source))return false;
 if(f.year&&!row.playedOn?.startsWith(f.year))return false;
 if(f.competition&&!normalize(row.competition).includes(normalize(f.competition)))return false;
 if(f.q&&!normalize(`${row.competition} ${row.round} ${row.sourceName} ${row.winner.name} ${row.loser.name}`).includes(normalize(f.q)))return false;
 if(f.country&&row.competitionMeta?.countryCode!==f.country)return false;
 if(f.level&&row.competitionMeta?.level!==f.level)return false;
 return true;
}
const cache=new Map<string,{until:number;body:unknown}>();
const blockedUntil=new Map<string,number>();
const pending=new Map<string,Promise<any>>();
async function read(get:ScoreFetch,url:string,now:number,token?:string){
 const host=new URL(url).hostname;
 // A 429 stops further reads from the provider, rather than retrying around its quota.
 const throttleKey=host;
 if((blockedUntil.get(throttleKey)||0)>now)throw Error("HTTP 429 (pause fournisseur)");
 const hit=!token?cache.get(url):undefined;
 if(hit&&hit.until>now)return hit.body;
 if(!token&&pending.has(url))return pending.get(url)!;
 const work=(async()=>{
  const r=await get(url,{method:"GET",redirect:"error",headers:{Accept:"application/json",...(token?{Authorization:`Bearer ${token}`}:{})}});
  if(r.status===429){const seconds=Number(r.headers.get("Retry-After"));blockedUntil.set(throttleKey,now+Math.max(120,Number.isFinite(seconds)?seconds:0)*1000);}
  if(!r.ok)throw Error(`HTTP ${r.status}`);
  if(Number(r.headers.get("content-length"))>2000000)throw Error("Réponse trop volumineuse");
  const raw=await r.text();if(raw.length>2000000)throw Error("Réponse trop volumineuse");
  const body=JSON.parse(raw);
  if(!token){if(cache.size>=128)cache.delete(cache.keys().next().value!);cache.set(url,{until:now+120000,body});}
  return body;
 })();
 if(!token)pending.set(url,work);
 try{return await work;}finally{if(!token)pending.delete(url);}
}
function detail(error:unknown){const message=error instanceof Error?error.message:"";return /^HTTP \d{3}(?: \(pause fournisseur\))?$/.test(message)?message:"Réponse inaccessible ou format inattendu";}
function diagnostic(id:string,results:DartsLiveResult[],success:number,total:number,errors:string[],extra=""):ScoreDiagnostic{
 return {id,state:results.length?"connected":success?"empty":"unavailable",count:results.length,detail:`${success}/${total} lectures valides${extra?` · ${extra}`:""}${errors.length?` · ${Array.from(new Set(errors)).join(", ")}`:""}`};
}
function n01List(body:any):any[]{if(body?.result!==0||!Array.isArray(body.list))throw Error("Format n01 inattendu");return body.list;}
function n01Player(row:any,tdid:string,cricket:boolean):DartsLivePlayer|null{
 if(!text(row?.name)||!score(row?.winLegs))return null;
 const pid=identifier(row.pid),tpid=identifier(row.tpid);
 const avg=!cricket&&typeof row.allScore==="number"&&Number.isFinite(row.allScore)&&row.allScore>=0&&typeof row.allDarts==="number"&&Number.isInteger(row.allDarts)&&row.allDarts>0?Math.round(row.allScore*300/row.allDarts)/100:undefined;
 return {name:text(row.name),score:row.winLegs,id:tpid?`${tdid}:${tpid}`:pid||null,matchStats:{legsWon:row.winLegs,...(avg!==undefined&&avg<=180?{average3:avg}:{})}};
}
/** n01 calls each set a match document. Exclude grouped sets and incomplete matches;
 * never convert one set into the final score of a multi-set match. */
export function n01Rows(body:any,tournament:any,now=Date.now()):DartsLiveResult[]{
 const tdid=identifier(tournament?.tdid),competition=text(tournament?.title);
 if(!tdid||!competition||!["darts","softdarts"].includes(tournament?.kind))return [];
 const resultRows:DartsLiveResult[]=[];
 for(const row of n01List(body)){
  const mid=identifier(row?.mid),playedOn=seconds(row?.startTime,now);
  if(!mid||row.tdid!==tdid||row.endMatch!==1||!playedOn||!Array.isArray(row.statsData)||row.statsData.length!==2)continue;
  if(row.match_type!==undefined&&row.match_type!=="01"&&row.match_type!=="cricket")continue;
  if(row.scid)continue;
  if(typeof row.currentSet==="number"&&row.currentSet>0)continue;
  const cricket=row.match_type==="cricket",a=n01Player(row.statsData[0],tdid,cricket),b=n01Player(row.statsData[1],tdid,cricket);
  if(!a||!b||!distinct(a,b)||a.score===b.score||Math.max(a.score!,b.score!)===0)continue;
  const url=`https://n01darts.com/n01/${tournament.lgid?"league/season":"tournament/comp"}.php?id=${encodeURIComponent(tdid)}`;
  const round=[cricket?"Cricket":"X01",row.schid?"Rencontre individuelle":"Legs"].join(" · ");
  resultRows.push(result(`n01-${mid}`,"darts",competition,playedOn,round,a,b,"n01",url,metadata(tournament)));
 }
 return resultRows;
}
/** An actual n01 league card can contain multiple games. Only the provider's
 * final scoreboard (end_schedule=1) supplies the completed aggregate. */
export function n01GroupedRow(body:any,tournament:any,expected:any,now=Date.now()):DartsLiveResult|null{
 const tdid=identifier(tournament?.tdid),mid=identifier(expected?.mid),scid=identifier(expected?.scid),competition=text(tournament?.title);
 const playedOn=seconds(body?.startTime,now),x=body?.sets?.[0],y=body?.sets?.[1],a=body?.players?.[0],b=body?.players?.[1];
 if(!tdid||!mid||!scid||!competition||!["darts","softdarts"].includes(tournament.kind)||body?.result!==0||body.tdid!==tdid||body.mid!==mid||body.scid!==scid||body.end_match!==1||body.end_schedule!==1||!playedOn||!Array.isArray(body.players)||body.players.length!==2||!Array.isArray(body.sets)||body.sets.length!==2||!score(x)||!score(y)||x+y===0||!text(a?.name)||!text(b?.name)||!identifier(a?.tpid)||!identifier(b?.tpid)||a.tpid===b.tpid)return null;
 const sourceUrl=`https://n01darts.com/n01/${tournament.lgid?"league/season":"tournament/comp"}.php?id=${encodeURIComponent(tdid)}`;
 const round=body.format?.schedule===1?"Rencontre par équipes · parties gagnées":"Sets gagnés";
 return result(`n01-group-${scid}`,"darts",competition,playedOn,round,{id:`${tdid}:${a.tpid}`,name:text(a.name),score:x},{id:`${tdid}:${b.tpid}`,name:text(b.name),score:y},"n01",sourceUrl,metadata(tournament));
}
async function n01Scores(get:ScoreFetch,f:Filters,now:number,cursor:string):Promise<Collection>{
 const count=4,pageSize=100;
 const parsed=cursor.match(/^n01:(\d{1,5}):(\d{1,5})$/);
 if(cursor&&!parsed)return {results:[],diagnostics:[],nextCursor:null};
 const skip=parsed?Number(parsed[1]):0,matchSkip=parsed?Number(parsed[2]):0;
 if(skip>10000||matchSkip>10000||skip%count||matchSkip%pageSize)return {results:[],diagnostics:[],nextCursor:null};
 const params=new URLSearchParams({kind__in:"darts,softdarts",sort:"updateTime",order:"desc",skip:String(skip),count:String(count)});
 if(f.competition)params.set("keyword",f.competition.slice(0,100));
 // Some real league seasons publish t_date=0. Filter dates on the matches, not the season header.
 const results:DartsLiveResult[]=[],errors:string[]=[];const grouped:Array<{t:any;row:any}>=[];let good=0,total=1,moreMatches=false;
 try{
  const tournaments=n01List(await read(get,`${N01}/tournament/list?${params}`,now));good++;
  const eligible=tournaments.slice(0,count).filter(t=>identifier(t?.tdid)&&text(t.title)&&["darts","softdarts"].includes(t.kind));
  total+=eligible.length;
  await Promise.all(eligible.map(async t=>{
   try{
    const p=new URLSearchParams({tdid:t.tdid,endMatch:"1",sort:"startTime",order:"desc",skip:String(matchSkip),count:String(pageSize),fields:"mid,tdid,tmid,schid,scid,match_type,title,startTime,endMatch,statsData,endSchedule,currentSet"});
    if(f.year&&/^\d{4}$/.test(f.year)){p.set("startTime__gte",String(Date.UTC(Number(f.year),0,1)/1000));p.set("startTime__lt",String(Date.UTC(Number(f.year)+1,0,1)/1000));}
    const body=await read(get,`${N01}/match/list?${p}`,now);const rows=n01List(body);good++;
    if(rows.length>=pageSize)moreMatches=true;
    results.push(...n01Rows(body,t,now));
    for(const row of rows)if(identifier(row?.mid)&&identifier(row?.scid)&&row.tdid===t.tdid&&row.endMatch===1&&row.endSchedule===1)grouped.push({t,row});
   }catch(e){errors.push(detail(e));}
  }));
  // Verify aggregates by the documented public scoreboard; a partial set is never a full match.
  const ids=new Set<string>();const finals=grouped.sort((a,b)=>Number(b.row.startTime)-Number(a.row.startTime)).filter(({row})=>!ids.has(row.scid)&&!!ids.add(row.scid)).slice(0,8);
  total+=finals.length;let verifiedGroups=0;
  await Promise.all(finals.map(async ({t,row})=>{try{const body=await read(get,`${N01}/match/live?mid=${encodeURIComponent(row.mid)}`,now);if(body?.result!==0||body.mid!==row.mid)throw Error("Scoreboard n01 invalide");good++;const r=n01GroupedRow(body,t,row,now);if(r){results.push(r);verifiedGroups++;}}catch(e){errors.push(detail(e));}}));
  const next=moreMatches&&matchSkip<10000?`n01:${skip}:${matchSkip+pageSize}`:tournaments.length===count&&skip<10000?`n01:${skip+count}:0`:null;
  const found=results.filter(r=>matches(r,f));
  return {results:found,diagnostics:[diagnostic("n01",found,good,total,errors,`${eligible.length} tournois examinés · matchs individuels et cartes de ligue finales · ${verifiedGroups}/${grouped.length} agrégats confirmés`)],nextCursor:next};
 }catch(e){errors.push(detail(e));return {results:[],diagnostics:[diagnostic("n01",[],0,total,errors)],nextCursor:null};}
}
/** PongIQ public tournament endpoint. Require a completed timestamp, the final
 * status, both IDs and the declared winner to agree with the published gamesWon. */
function pongCategoryName(category:any){return text(category?.name)||[text(category?.discipline),text(category?.ageCategoryCode)].filter(Boolean).join(" · ");}
export function pongIqRows(body:any,event:any,category:any,now=Date.now()):DartsLiveResult[]{
 const name=text(event?.name),categoryName=pongCategoryName(category),slug=identifier(event?.slug);
 if(!name||!categoryName||!slug||!Array.isArray(body?.data?.matches))throw Error("Format PongIQ inattendu");
 return body.data.matches.flatMap((entry:any)=>{
  const row=entry?.match??entry;
  const mid=identifier(row?.id),playedOn=date(row?.completedAt,now),home=identifier(row?.homeId),away=identifier(row?.awayId),win=identifier(row?.winnerId);
  const x=row?.gamesWon?.home,y=row?.gamesWon?.away;
  if(!mid||!playedOn||!home||!away||home===away||!text(row?.homeName)||!text(row?.awayName)||row.matchKind!=="tournament"||!["completed","finished","confirmed"].includes(row.status)||!score(x)||!score(y)||x===y||(x>y?home:away)!==win)return [];
  return [result(`pongiq-${mid}`,"pingpong",`${name} · ${categoryName}`,playedOn,text(row.stageLabel)||text(row.stage),{name:text(row.homeName),id:home,score:x},{name:text(row.awayName),id:away,score:y},"PongIQ",`${PONGIQ}/m/${encodeURIComponent(mid)}`,metadata(event))];
 });
}
async function pongIqScores(get:ScoreFetch,f:Filters,now:number):Promise<Collection>{
 const results:DartsLiveResult[]=[],errors:string[]=[];let good=0,total=1;
 try{
  const body=await read(get,`${PONGIQ}/api/v1/events`,now);if(!Array.isArray(body?.data?.events))throw Error("Format PongIQ inattendu");good++;
  const events=body.data.events.filter((e:any)=>identifier(e?.slug)&&text(e?.name)&&(!f.year||String(e.startDate||"").startsWith(f.year))&&(!f.competition||normalize(e.name).includes(normalize(f.competition)))).sort((a:any,b:any)=>String(b.startDate||"").localeCompare(String(a.startDate||""))).slice(0,3);
  total+=events.length;
  await Promise.all(events.map(async (event:any)=>{
   try{
    const body=await read(get,`${PONGIQ}/api/v1/events/${encodeURIComponent(event.slug)}`,now);
    const categories=body?.data?.categories??body?.data?.event?.categories??body?.data?.subevents??body?.data?.event?.subevents;
    if(!Array.isArray(categories))throw Error("Catégories PongIQ absentes");good++;
    const selected=categories.filter((c:any)=>identifier(c?.id)&&c?.eventId===event.id&&pongCategoryName(c)).slice(0,3);total+=selected.length;
    await Promise.all(selected.map(async (category:any)=>{
     try{const rows=await read(get,`${PONGIQ}/api/v1/subevents/${encodeURIComponent(category.id)}/matches`,now);if(rows?.data?.subevent?.id!==category.id||rows.data.subevent.eventId!==event.id)throw Error("Catégorie PongIQ incorrecte");results.push(...pongIqRows(rows,event,category,now));good++;}catch(e){errors.push(detail(e));}
    }));
   }catch(e){errors.push(detail(e));}
  }));
 }catch(e){errors.push(detail(e));}
 const found=results.filter(r=>matches(r,f));
 return {results:found,diagnostics:[diagnostic("PongIQ",found,good,total,errors,"Tournois publics, 3 événements / 3 catégories maximum par relevé")],nextCursor:null};
}

type TioTarget={sport:string;providerSport:string;tournamentId:string;matchIds:string[];competition:string;competitionMeta?:DartsCompetitionMeta};
function tioTargets(env:TournamentScoreEnv,sport:string):TioTarget[]{
 const providerSport=TIO_SPORTS[sport as keyof typeof TIO_SPORTS];if(!providerSport)return [];
 try{const body=JSON.parse(env.TOURNAMENT_APP_TARGETS_JSON||"[]");return list(body).filter(t=>t?.sport===sport&&t.providerSport===providerSport&&identifier(t.tournamentId)&&text(t.competition)&&Array.isArray(t.matchIds)).slice(0,4).map(t=>({sport,providerSport,tournamentId:t.tournamentId,matchIds:Array.from(new Set<string>(t.matchIds.map(identifier).filter(Boolean))).slice(0,10),competition:text(t.competition),competitionMeta:metadata(t.competitionMeta)}));}catch{return [];}
}
export function tournamentAppConfigured(env:TournamentScoreEnv,sport:string){const key=TIO_KEYS[sport as keyof typeof TIO_KEYS];return !!key&&!!env[key]?.trim()&&tioTargets(env,sport).some(t=>t.matchIds.length>0);}
/** Per-discipline public key; the provider scopes reads to this exact sport.
 * Explicit operator-selected public tournament/match IDs, not guessed endpoints. */
export function tournamentAppRow(row:any,target:TioTarget,now=Date.now()):DartsLiveResult|null{
 if(!target||target.providerSport!==TIO_SPORTS[target.sport as keyof typeof TIO_SPORTS]||!identifier(target.tournamentId))return null;
 const mid=identifier(row?.id),playedOn=date(row?.endTime,now),a=row?.entries?.[0],b=row?.entries?.[1],x=row?.displayScore?.[0],y=row?.displayScore?.[1];
 if(!mid||!target.matchIds.includes(mid)||row.state!=="played"||!playedOn||!Array.isArray(row.entries)||row.entries.length!==2||!Array.isArray(row.displayScore)||row.displayScore.length!==2||!score(x)||!score(y)||!identifier(a?.id)||!identifier(b?.id)||a.id===b.id||!text(a.name)||!text(b.name))return null;
 return result(`tournamentapp-${target.sport}-${target.tournamentId}-${mid}`,target.sport,target.competition,playedOn,[text(row.disciplineName),text(row.groupName),text(row.roundName)].filter(Boolean).join(" · "),{id:a.id,name:text(a.name),score:x},{id:b.id,name:text(b.name),score:y},"Tournament.app",`https://tournament.app/`,target.competitionMeta||{});
}
async function tournamentAppScores(env:TournamentScoreEnv,sport:string,get:ScoreFetch,f:Filters,now:number):Promise<Collection>{
 const keyName=TIO_KEYS[sport as keyof typeof TIO_KEYS],key=keyName?env[keyName]?.trim():undefined,targets=tioTargets(env,sport);
 if(!key||!targets.some(t=>t.matchIds.length))return {results:[],diagnostics:[{id:"Tournament.app",state:"unconfigured",count:0,detail:"Clé publique de la discipline et identifiants de rencontres publiques requis."}],nextCursor:null};
 const jobs=targets.filter(t=>!f.competition||normalize(t.competition).includes(normalize(f.competition))).flatMap(t=>t.matchIds.map(id=>({t,id}))).slice(0,12);
 const results:DartsLiveResult[]=[],errors:string[]=[];let good=0;
 // Never read a different sport with the same public key, and never send a token to any other host.
 await Promise.all(jobs.map(async ({t,id})=>{try{const body=await read(get,`${TIO}/tournaments/${encodeURIComponent(t.tournamentId)}/matches/${encodeURIComponent(id)}`,now,key);if(body?.id!==id)throw Error("Identité rencontre incorrecte");good++;const row=tournamentAppRow(body,t,now);if(row)results.push(row);}catch(e){errors.push(detail(e));}}));
 const found=results.filter(r=>matches(r,f));
 return {results:found,diagnostics:[diagnostic("Tournament.app",found,good,jobs.length,errors,"Sélection de rencontres publiques configurée, 12 maximum par relevé")],nextCursor:null};
}
export async function collectTournamentScores(sport:string,env:TournamentScoreEnv,get:ScoreFetch,filters:Filters={},now=Date.now(),cursor=""):Promise<Collection>{
 const tasks:Promise<Collection>[]=[];
 if(sport==="darts"&&sourceMatches("n01",filters.source)&&(!cursor||cursor.startsWith("n01:")))tasks.push(n01Scores(get,filters,now,cursor));
 if(sport==="pingpong"&&sourceMatches("PongIQ",filters.source)&&!cursor)tasks.push(pongIqScores(get,filters,now));
 if(TIO_KEYS[sport as keyof typeof TIO_KEYS]&&sourceMatches("Tournament.app",filters.source)&&!cursor)tasks.push(tournamentAppScores(env,sport,get,filters,now));
 const values=await Promise.all(tasks);const seen=new Set<string>();
 return {results:values.flatMap(v=>v.results).filter(r=>!seen.has(r.id)&&!!seen.add(r.id)),diagnostics:values.flatMap(v=>v.diagnostics),nextCursor:values.find(v=>v.nextCursor)?.nextCursor||null};
}
