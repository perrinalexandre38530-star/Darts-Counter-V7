import type { DartsLiveFixture,DartsLiveResult } from '../dartsLive/types';
import type { SportLiveOverview } from './types';
import { directoryText,directoryMatchKey,playerRef,readPlayerFavorites,readCompetitionFavorites,type PlayerRef,type CompetitionRef } from './dartsPlayerDirectoryModel';
import { buildOrganizationDirectory,readEntityFavorites } from './dartsOrganizationDirectoryModel';
export const FOLLOW_CHANGE='mss-live-darts-favorites-change';
export const FOLLOW_LABELS_KEY='mss.live.darts.following.labels.v1';
export const FOLLOW_STATE_KEY='mss.live.darts.following.v1';
export type Favorites={players:PlayerRef[];competitions:CompetitionRef[];entities:string[]};
export const readFollowingFavorites=(s:Pick<Storage,'getItem'>):Favorites=>({players:readPlayerFavorites(s),competitions:readCompetitionFavorites(s),entities:readEntityFavorites(s)});
export const favoriteSignature=(f:Favorites)=>JSON.stringify([f.players.map(p=>p.key).sort(),f.competitions.map(c=>c.key).sort(),[...f.entities].sort()]);
export type FollowItem={key:string;kind:'result'|'live'|'agenda';title:string;competition:string;source:string;date:string;detail:string;alertAt?:number;logo?:string;country?:string};
const clean=(v:unknown)=>typeof v==='string'?v.trim():'';
const timestamp=(v:unknown)=>Date.parse(clean(v));
const stable=(...v:string[])=>JSON.stringify(v);
const DAY=86400000;
const recentLive=(v:{liveAsOf?:string|null},now:number)=>{const t=timestamp(v.liveAsOf);return Number.isFinite(t)&&t<=now+60000&&now-t<=5*60000;};
const fixtureKey=(f:DartsLiveFixture)=>stable('fixture',directoryText(f.sourceName),f.id,clean(f.competition),clean(f.startsAt||f.date));
const resultItem=(r:DartsLiveResult):FollowItem=>({key:stable('result',directoryMatchKey(r)),kind:'result',title:`${r.winner.name} – ${r.loser.name}`,competition:clean(r.competition),source:clean(r.sourceName),date:clean(r.playedOn),detail:`${r.winner.score??'—'} – ${r.loser.score??'—'}${r.round?` · ${r.round}`:''}`,alertAt:timestamp(r.playedOn),country:clean(r.competitionMeta?.countryCode),logo:clean(r.competitionMeta?.logoUrl)});
export function buildFollowing(feed:SportLiveOverview|null,f:Favorites,now=Date.now(),labels?:Map<string,string>):FollowItem[]{
 if(!feed||feed.sport!=='darts'||!f.players.length&&!f.competitions.length&&!f.entities.length)return [];
 const playerKeys=new Set(f.players.map(p=>p.key)),entities=new Set(f.entities),items=new Map<string,FollowItem>();
 const matchPlayer=(p:Parameters<typeof playerRef>[0],source?:string|null)=>{const ref=playerRef(p,source);return !!ref&&playerKeys.has(ref.key);};
 const matchCompetition=(name:unknown,source:unknown,country:unknown,date:unknown)=>f.competitions.some(c=>!!c.source&&!!source&&directoryText(c.source)===directoryText(source)&&directoryText(c.name)===directoryText(name)&&c.country.toUpperCase()===clean(country).toUpperCase()&&c.season===clean(date).slice(0,4));
 const add=(v:FollowItem)=>{if(v.source&&!items.has(v.key))items.set(v.key,v);};
 // Reuse P4 identity and declared affiliation rules. Live matches are adapted as fixtures only for matching.
 const lives=(feed.live||[]).filter(r=>recentLive(r,now));
 const liveFixtures=lives.map(r=>({...r,date:r.startsAt||r.liveAsOf,startsAt:r.startsAt||r.liveAsOf}));
 const upcoming=(value:unknown)=>{const v=clean(value),t=timestamp(v);if(!Number.isFinite(t))return false;if(/^\d{4}-\d{2}-\d{2}$/.test(v)){const d=new Date(now);const today=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;return v>=today;}return t>=now;};
 const fixtures=(feed.fixtures||[]).filter(r=>upcoming(r.startsAt||r.date));
 const events=(feed.events||[]).filter(e=>e.status==='live'?recentLive(e,now):e.status==='upcoming'&&upcoming(e.startsAt));
 const linkedResults=new Set<string>(),linkedFixtures=new Set<string>(),linkedEvents=new Set<string>();
 if(entities.size){for(const e of buildOrganizationDirectory({rows:feed.results||[],fixtures:[...fixtures,...liveFixtures],events})){if(!entities.has(e.key))continue;labels?.set(e.key,e.name);for(const r of e.results)linkedResults.add(directoryMatchKey(r));for(const r of e.fixtures)linkedFixtures.add(fixtureKey(r));for(const r of e.events)linkedEvents.add(stable(directoryText(r.sourceName),r.id));}}
 for(const r of feed.results||[]){if(!r.winner||!r.loser)continue;if(linkedResults.has(directoryMatchKey(r))||[r.winner,r.loser].some(p=>matchPlayer(p,r.sourceName))||matchCompetition(r.competition,r.sourceName,r.competitionMeta?.countryCode,r.playedOn))add(resultItem(r));}
 const fixtureMatches=(r:DartsLiveFixture)=>linkedFixtures.has(fixtureKey(r))||(r.players||[]).some(p=>matchPlayer(p,r.sourceName))||matchCompetition(r.competition,r.sourceName,r.competitionMeta?.countryCode,r.startsAt||r.date);
 for(const r of fixtures){if(fixtureMatches(r))add({key:fixtureKey(r),kind:'agenda',title:(r.players||[]).map(p=>p.name).join(' – ')||clean(r.competition),competition:clean(r.competition),source:clean(r.sourceName),date:clean(r.startsAt||r.date),detail:clean(r.round),country:clean(r.competitionMeta?.countryCode),logo:clean(r.competitionMeta?.logoUrl)});}
 for(let i=0;i<lives.length;i++){const r=lives[i], fixture=liveFixtures[i];if(fixtureMatches(fixture))add({key:stable('live-match',directoryText(r.sourceName),r.id),kind:'live',title:(r.players||[]).map(p=>p.name).join(' – ')||clean(r.competition),competition:clean(r.competition),source:clean(r.sourceName),date:clean(r.liveAsOf),detail:(r.players||[]).map(p=>p.score??'—').join(' – '),alertAt:timestamp(r.liveAsOf),country:clean(r.competitionMeta?.countryCode),logo:clean(r.competitionMeta?.logoUrl)});}
 for(const e of events){if(linkedEvents.has(stable(directoryText(e.sourceName),e.id))||matchCompetition(e.title,e.sourceName,e.competitionMeta?.countryCode,e.startsAt)){const live=e.status==='live';add({key:stable(live?'live-event':'agenda-event',directoryText(e.sourceName),e.id),kind:live?'live':'agenda',title:e.title,competition:e.title,source:clean(e.sourceName),date:clean(e.startsAt||e.liveAsOf),detail:clean(e.resultLabel||e.subtitle),alertAt:live?timestamp(e.liveAsOf):undefined,country:clean(e.competitionMeta?.countryCode),logo:clean(e.competitionMeta?.logoUrl)});}}
 return [...items.values()].sort((a,b)=>a.kind==='agenda'&&b.kind==='agenda'?a.date.localeCompare(b.date):b.date.localeCompare(a.date));
}
export type FollowAlert={key:string;kind:'result'|'live';title:string;source:string;detail:string;observedAt:number;read:boolean};
export type FollowState={enabled:boolean;signature:string;initialized:boolean;seen:Record<string,number>;alerts:FollowAlert[]};
export const emptyFollowState=():FollowState=>({enabled:false,signature:'',initialized:false,seen:{},alerts:[]});
export function readFollowState(s:Pick<Storage,'getItem'>):FollowState{try{const v=JSON.parse(s.getItem(FOLLOW_STATE_KEY)||'null');if(!v||typeof v.enabled!=='boolean')return emptyFollowState();return {enabled:v.enabled,signature:typeof v.signature==='string'?v.signature:'',initialized:v.initialized===true,seen:Object.fromEntries(Object.entries(v.seen||{}).filter(([k,n])=>k.length<3000&&typeof n==='number'&&Number.isFinite(n)).slice(-10000)) as Record<string,number>,alerts:Array.isArray(v.alerts)?v.alerts.filter((a:FollowAlert)=>a&&typeof a.key==='string'&&typeof a.title==='string'&&typeof a.source==='string'&&typeof a.detail==='string'&&typeof a.observedAt==='number'&&typeof a.read==='boolean'&&['result','live'].includes(a.kind)).slice(0,100):[]};}catch{return emptyFollowState();}}
export function observeFollowing(state:FollowState,items:FollowItem[],signature:string,now=Date.now()):FollowState{
 if(!state.enabled)return state;
 const baseline=!state.initialized||state.signature!==signature;
 const seen=Object.fromEntries(Object.entries(state.seen).filter(([,t])=>now-t<7*DAY));
 const alerts:FollowAlert[]=[];
 for(const item of items){if(item.kind==='agenda'||!Number.isFinite(item.alertAt)||(item.alertAt as number)>now+60000||now-(item.alertAt as number)>2*DAY)continue;
  if(!baseline&&!Object.prototype.hasOwnProperty.call(seen,item.key))alerts.push({key:item.key,kind:item.kind,title:item.title,source:item.source,detail:item.detail,observedAt:now,read:false});seen[item.key]=now;
 }
 const next={...state,signature,initialized:true,seen:Object.fromEntries(Object.entries(seen).sort((a,b)=>a[1]-b[1]).slice(-10000)),alerts:[...alerts.slice(0,100),...state.alerts].slice(0,100)};
 return next;
}

export function readFollowingLabels(storage:Pick<Storage,'getItem'>):Map<string,string>{try{const data=JSON.parse(storage.getItem(FOLLOW_LABELS_KEY)||'[]');if(!Array.isArray(data))return new Map();return new Map(data.filter((v:unknown)=>Array.isArray(v)&&v.length===2&&typeof v[0]==='string'&&typeof v[1]==='string').slice(-500));}catch{return new Map();}}
export function rememberFollowingLabel(storage:Pick<Storage,'getItem'|'setItem'>,key:string,name:string){const labels=readFollowingLabels(storage);labels.delete(key);if(name)labels.set(key,name);storage.setItem(FOLLOW_LABELS_KEY,JSON.stringify([...labels].slice(-500)));}
