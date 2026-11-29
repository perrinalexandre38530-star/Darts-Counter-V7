import type { DartsLiveResult,DartsLiveFixture } from '../dartsLive/types';
import type { SportLiveSource,SportLiveEvent,SportLiveCompetitionIndexEntry } from './types';
import { directoryText,directoryMatchKey,playerRef,type PlayerRef,type CompetitionRef } from './dartsPlayerDirectoryModel';
import { normalizeDartsOrganizations,directoryHttps,type DartsOrganizationRef } from './dartsOrganizationMetadata';
export type EntityKind='competition'|'federation'|'league'|'club'|'catalog';
export type DirectoryEntry={key:string;kind:EntityKind;name:string;source:string;country:string;continent:string;region:string;season:string;logo?:string;website?:string;description?:string;results:DartsLiveResult[];fixtures:DartsLiveFixture[];events:SportLiveEvent[];players:Map<string,PlayerRef>;competitionKeys:Set<string>;organizationKeys:Set<string>;indexed?:boolean};
const clean=(v:unknown)=>typeof v==='string'?v.trim():'';
const cc=(v:unknown)=>/^[A-Z]{2}$/.test(clean(v).toUpperCase())?clean(v).toUpperCase():'';
const year=(v:unknown)=>/^\d{4}/.test(clean(v))?clean(v).slice(0,4):'';
const identity=(...v:string[])=>JSON.stringify(v);
export const ENTITY_FAVORITES_KEY='mss.live.darts.organizations.v1';
export function readEntityFavorites(storage:Pick<Storage,'getItem'>):string[]{try{const raw:unknown=JSON.parse(storage.getItem(ENTITY_FAVORITES_KEY)||'[]');return Array.isArray(raw)?[...new Set(raw.filter((v):v is string=>typeof v==='string'&&v.length<=1200))].slice(0,500):[];}catch{return [];}}
export function competitionSearchRef(e:DirectoryEntry):CompetitionRef {return {key:e.key,name:e.name,source:e.source,country:e.country,season:e.season};}
export function buildOrganizationDirectory({rows,fixtures=[],events=[],sources=[],index=[]}:{rows:readonly DartsLiveResult[];fixtures?:readonly DartsLiveFixture[];events?:readonly SportLiveEvent[];sources?:readonly SportLiveSource[];index?:readonly SportLiveCompetitionIndexEntry[]}):DirectoryEntry[]{
 const map=new Map<string,DirectoryEntry>();
 function entry(e:Omit<DirectoryEntry,'results'|'fixtures'|'events'|'players'|'competitionKeys'|'organizationKeys'>){let old=map.get(e.key);if(!old){old={...e,results:[],fixtures:[],events:[],players:new Map(),competitionKeys:new Set(),organizationKeys:new Set()};map.set(e.key,old);}else{old.logo ||= e.logo;old.website ||= e.website;old.country ||= e.country;old.region ||= e.region;old.continent ||= e.continent;}return old;}
 const org=(o:DartsOrganizationRef,source:string)=>entry({key:identity(o.kind,directoryText(source),o.id?'id':'name',o.id||directoryText(o.name),o.id?'':cc(o.countryCode),o.id?'':directoryText(o.regionLabel)),kind:o.kind,name:o.name,source,country:cc(o.countryCode),region:clean(o.regionLabel),continent:'',season:'',logo:directoryHttps(o.logoUrl),website:directoryHttps(o.websiteUrl)});
 const comp=(name:string,source:string,season:string,meta:DartsLiveResult['competitionMeta'])=>entry({key:identity('competition',directoryText(source),directoryText(name),cc(meta?.countryCode),directoryText(meta?.regionLabel),season),kind:'competition',name,source,country:cc(meta?.countryCode),continent:clean(meta?.continent),region:clean(meta?.regionLabel),season,logo:directoryHttps(meta?.logoUrl),website:directoryHttps(meta?.logoPageUrl)});
 const addPlayer=(e:DirectoryEntry,p:PlayerRef|null)=>{if(p)e.players.set(p.key,p);};
 const seen=new Set<string>();
 for(const row of rows){const source=clean(row.sourceName),name=clean(row.competition);if(!name||!source||!row.winner||!row.loser)continue;const key=directoryMatchKey(row);if(seen.has(key))continue;seen.add(key);
   const c=comp(name,source,year(row.playedOn),row.competitionMeta);c.results.push(row);
   const links=new Map<string,DirectoryEntry>();
   for(const o of normalizeDartsOrganizations(row.competitionMeta?.organizations)){const e=org(o,source);links.set(e.key,e);}
   for(const p of [row.winner,row.loser]){const ref=playerRef(p,source);addPlayer(c,ref);for(const o of normalizeDartsOrganizations(p.organizations).filter(v=>v.kind==='club')){const e=org(o,source);links.set(e.key,e);addPlayer(e,ref);}}
   for(const e of links.values()){if(e.kind!=='club')for(const p of [row.winner,row.loser])addPlayer(e,playerRef(p,source));e.results.push(row);e.competitionKeys.add(c.key);c.organizationKeys.add(e.key);}
 }
 const seenFixtures=new Set<string>();
 for(const f of fixtures){const source=clean(f.sourceName),name=clean(f.competition);if(!name||!source)continue;const k=identity(source,f.id,name,clean(f.startsAt));if(seenFixtures.has(k))continue;seenFixtures.add(k);const c=comp(name,source,year(f.startsAt||f.date),f.competitionMeta);c.fixtures.push(f);const links=new Map<string,DirectoryEntry>();for(const o of normalizeDartsOrganizations(f.competitionMeta?.organizations)){const e=org(o,source);links.set(e.key,e);}for(const p of f.players||[]){const ref=playerRef(p,source);addPlayer(c,ref);for(const o of normalizeDartsOrganizations(p.organizations).filter(v=>v.kind==='club')){const e=org(o,source);links.set(e.key,e);addPlayer(e,ref);}}for(const e of links.values()){if(e.kind!=='club')for(const p of f.players||[])addPlayer(e,playerRef(p,source));e.fixtures.push(f);e.competitionKeys.add(c.key);c.organizationKeys.add(e.key);}}
 const seenEvents=new Set<string>();
 for(const v of events){const source=clean(v.sourceName),name=clean(v.title);if(!source||!name)continue;const k=identity(source,v.id);if(seenEvents.has(k))continue;seenEvents.add(k);const c=comp(name,source,year(v.startsAt),v.competitionMeta);c.events.push(v);for(const o of normalizeDartsOrganizations(v.competitionMeta?.organizations)){const e=org(o,source);e.events.push(v);e.competitionKeys.add(c.key);c.organizationKeys.add(e.key);}}
 // Index entries have no source field. Keep them distinct; never attribute an archive to a provider.
 const covered=new Set([...map.values()].filter(e=>e.kind==='competition').map(e=>identity(directoryText(e.name),e.country,e.season)));
 for(const v of index){const name=clean(v.name);if(!name)continue;for(const s of (v.seasons?.length?v.seasons:['']).filter(s=>s!== 'UNKNOWN'||v.seasons?.length===1)){const season=year(s);if(covered.has(identity(directoryText(name),cc(v.countryCode),season)))continue;const e=comp(name,'',season,v);e.indexed=true;}}
 // Existing curated catalog only: these are links, not verified affiliations or imported matches.
 for(const s of sources){if(s.sport!=='darts'||!s.official||!['governing_body','tour'].includes(s.kind))continue;entry({key:identity('catalog',s.id),kind:'catalog',name:s.name,source:s.shortName||s.name,country:cc(s.countryCode)||(s.id==='ffdarts'?'FR':''),continent: s.countryCode ? (s.regions.includes('africa')?'Afrique':s.regions.includes('oceania')?'Océanie':s.regions.includes('latin_america')?'Amérique latine':s.regions.includes('north_america')?'Amérique du Nord':s.regions.includes('asia')?'Asie':s.regions.includes('europe')?'Europe':'') : '',region:'',season:'',website:directoryHttps(s.homeUrl),description:s.description});}
 return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'fr')||b.season.localeCompare(a.season)||a.source.localeCompare(b.source));
}
