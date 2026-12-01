import { managedCompetitionKey, parseManagedCompetitionFeed } from "./officialCompetitionFeed";
import { COUNTRY_NAME_TO_CODE } from "../lib/countryNames";
import { cleanLiveText, freshLive, knownScore } from "./liveDataQuality";

/** Read the existing authorized competition imports, not an external directory. */
type Bucket = Pick<R2Bucket,"list"|"get">;
function countryCodeFor(country:string):string|null {
  if(/^[A-Z]{2}$/i.test(country.trim())) return country.trim().toUpperCase();
  const key=country.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
  if(Object.prototype.hasOwnProperty.call(COUNTRY_NAME_TO_CODE,key)) return COUNTRY_NAME_TO_CODE[key];
  const target=country.trim().toLowerCase();
  for(const code of ["FR","GB","BE","CH","DE","NL","ES","IT","PT","US","CA","AU","NZ","IE","AT","DK","SE","NO","FI","PL","CZ","SK","HU","JP","CN","KR","IN","BR","AR","ZA"]) {
    for(const lang of ["fr","en"]) try {if(new Intl.DisplayNames([lang],{type:"region"}).of(code)?.toLowerCase()===target)return code;} catch {}
  }
  return null;
}
async function readManagedFeedRows(bucket: Bucket, sport: string, keyPath: string, now: number) {
  const raw=await (await bucket.get(keyPath))?.json<any>();
  return projectManagedFeedRows(raw,sport,keyPath,now);
}
export function projectManagedFeedRows(raw:any,sport:string,keyPath:string,now=Date.now()) {
  const live: any[] = [], fixtures: any[] = [], results: any[] = [];
  const feed=parseManagedCompetitionFeed(raw,sport);
  if (!feed || managedCompetitionKey(sport,feed.country,feed.competition,feed.season||"current")!==keyPath) throw new Error("invalid feed");
  // The parser sets updatedAt to now on ingestion. Never refresh a stored live timestamp on read.
  const asOf=typeof raw.updatedAt==="string"?raw.updatedAt:null;
  const countryCode=countryCodeFor(feed.country)||feed.competitionMeta?.countryCode||null;
  const countryName=feed.country;
  const key=keyPath.slice(`sports-live-official/v1/${sport}/`.length);
  const rows: Array<{id:string;participantA:string;participantB:string;scoreA:number|null;scoreB:number|null;status:string;startsAt:string|null;dateOnly?:string|null;round:string|null}>=(feed.matches||[]).map(m=>({...m,round:m.stage}));
  // Bracket-only imports may contain real matches too; prefer explicit match records.
  const ids=new Set(rows.map(m=>m.id));
  for(const round of feed.bracket) for(const m of round.matches) if(!ids.has(m.id)) {
    ids.add(m.id); rows.push({...m,round:round.name});
  }
  for(const m of rows) {
    const a=cleanLiveText(m.participantA), b=cleanLiveText(m.participantB);
    if(!a||!b||a==="À confirmer"||b==="À confirmer") continue;
    const players=[{name:a,score:knownScore(m.scoreA)?m.scoreA:null},{name:b,score:knownScore(m.scoreB)?m.scoreB:null}];
    const id=`managed-${key}-${m.id}`;
    const day=m.dateOnly||m.startsAt?.slice(0,10)||null;
    const base={id,competition:feed.competition,round:m.round,competitionMeta:{...feed.competitionMeta,countryCode,countryName},sourceName:feed.sourceName,sourceUrl:feed.sourceUrl};
    if(m.status==="finished") {
      // Legacy result fields: for a draw or missing score, retain source order.
      const reverse=knownScore(players[0].score)&&knownScore(players[1].score)&&players[1].score!>players[0].score!;
      results.push({...base,playedOn:m.startsAt||day,winner:players[reverse?1:0],loser:players[reverse?0:1]});
    } else if(m.status==="live"&&freshLive({id,liveAsOf:asOf},now)) {
      live.push({...base,players,startsAt:m.startsAt,date:day,liveAsOf:asOf});
    } else if(m.status==="scheduled" && (m.startsAt ? Date.parse(m.startsAt)>=now : !!day && day>=new Date(now).toISOString().slice(0,10))) {
      fixtures.push({...base,players:players.map(p=>({...p,score:null})),startsAt:m.startsAt,date:day});
    }
  }
  return {live,fixtures,results};
}

export async function readManagedOverview(bucket: Bucket | undefined, sport: string, now = Date.now()) {
  const live: any[] = [], fixtures: any[] = [], results: any[] = [];
  const warnings: string[] = [];
  if (!bucket) return {live,fixtures,results,warnings,read:0,partial:true};
  let read=0, partial=false;
  try {
    // A bounded first page prevents unbounded R2 reads on every refresh.
    const listing=await bucket.list({prefix:`sports-live-official/v1/${sport}/`,limit:24});
    partial=listing.truncated;
    const settled=await Promise.allSettled(listing.objects.map(async object=>{
      const rows=await readManagedFeedRows(bucket,sport,object.key,now);
      live.push(...rows.live); fixtures.push(...rows.fixtures); results.push(...rows.results);
      read++;
    }));
    const failed=settled.filter(r=>r.status==="rejected").length;
    if(failed) {partial=true;warnings.push(`Imports officiels : ${failed} fiche(s) illisible(s).`);}
    if(listing.truncated) warnings.push("Imports officiels : aperçu limité à 24 fiches ; autres compétitions accessibles dans la recherche paginée des résultats.");
  } catch {partial=true;warnings.push("Imports officiels : inventaire R2 indisponible.");}
  results.sort((a,b)=>String(b.playedOn||"").localeCompare(String(a.playedOn||""))||a.id.localeCompare(b.id));
  fixtures.sort((a,b)=>String(a.startsAt||a.date||"").localeCompare(String(b.startsAt||b.date||""))||a.id.localeCompare(b.id));
  if(results.length>3000||fixtures.length>3000||live.length>500) {partial=true;warnings.push("Imports officiels : volume de l’aperçu limité ; consulter les fiches compétition pour la suite.");}
  return {live:live.slice(0,500),fixtures:fixtures.slice(0,3000),results:results.slice(0,3000),warnings,read,partial};
}

/** Independent continuation for authorized imports. Scans at most eight keys and
 * returns at most 80 matches per request; a large competition is not truncated.
 * startAfter is scoped to the sport. Cursor offsets refer to filtered rows in
 * one competition; callers must restart after a concurrent import/update. */
export async function searchManagedResults(bucket: Bucket | undefined, sport: string, matches: (row:any)=>boolean, cursor="", skip=false, now=Date.now()) {
  const results:any[] = [], warnings:string[] = [];
  let scanned=0, nextCursor:string|null=null;
  const prefix=`sports-live-official/v1/${sport}/`;
  const output=()=>({results,warnings,scanned,nextCursor,configured:!!bucket,skipped:skip});
  if (!bucket || skip) return output();
  let after="", offset=0;
  if (cursor) {
    try {
      const data=JSON.parse(cursor);
      if (!data || typeof data.key!=="string" || !data.key.startsWith(prefix) || data.key.length>512 || !Number.isInteger(data.offset) || data.offset<0 || data.offset>12000) throw new Error();
      after=data.key; offset=data.offset;
    } catch {warnings.push("Imports officiels : curseur invalide, relancer la recherche.");return output();}
  }
  const continuation=(key:string,offset:number)=>JSON.stringify({key,offset});
  try {
    const listing=await bucket.list({prefix,limit:offset?7:8,...(after?{startAfter:after}:{})});
    const keys=[...(offset?[after]:[]),...listing.objects.map(o=>o.key).filter(k=>k.startsWith(prefix))];
    for (let i=0;i<keys.length;i++) {
      const key=keys[i];
      const start=i===0&&offset?offset:0;
      try {
        if(!key.endsWith(".json")) throw new Error("not a feed");
        const feed=await readManagedFeedRows(bucket,sport,key,now);
        scanned++;
        const rows=feed.results.filter(matches).sort((a,b)=>String(b.playedOn||"").localeCompare(String(a.playedOn||""))||a.id.localeCompare(b.id));
        const take=Math.min(80-results.length,Math.max(0,rows.length-start));
        results.push(...rows.slice(start,start+take));
        if (start+take<rows.length) {nextCursor=continuation(key,start+take);break;}
      } catch {warnings.push("Imports officiels : une fiche est illisible ou a changé pendant la recherche.");}
      if (results.length===80) {if(i<keys.length-1||listing.truncated)nextCursor=continuation(key,0);break;}
      if (i===keys.length-1 && listing.truncated) nextCursor=continuation(key,0);
    }
    // Non-feed objects should not stop traversal of later real keys.
    if (!keys.length && listing.truncated && listing.objects.length) {
      const last=listing.objects[listing.objects.length-1].key;
      if(last.startsWith(prefix))nextCursor=continuation(last,0);
      else warnings.push("Imports officiels : inventaire inattendu, recherche partielle.");
    }
  } catch {warnings.push("Imports officiels : inventaire R2 indisponible, réessayer.");}
  return output();
}
