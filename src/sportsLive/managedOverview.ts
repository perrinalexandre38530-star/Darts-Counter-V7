import { managedCompetitionKey, parseManagedCompetitionFeed } from "./officialCompetitionFeed";
import { cleanLiveText, freshLive, knownScore } from "./liveDataQuality";

/** Read the existing authorized competition imports, not an external directory. */
type Bucket = Pick<R2Bucket,"list"|"get">;
function countryCodeFor(country:string):string|null {
  if(/^[A-Z]{2}$/.test(country)) return country;
  const target=country.trim().toLowerCase();
  for(const code of ["FR","GB","BE","CH","DE","NL","ES","IT","PT","US","CA","AU","NZ","IE","AT","DK","SE","NO","FI","PL","CZ","SK","HU","JP","CN","KR","IN","BR","AR","ZA"]) {
    for(const lang of ["fr","en"]) try {if(new Intl.DisplayNames([lang],{type:"region"}).of(code)?.toLowerCase()===target)return code;} catch {}
  }
  return null;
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
      const raw=await (await bucket.get(object.key))?.json<any>();
      const feed=parseManagedCompetitionFeed(raw,sport);
      if (!feed || managedCompetitionKey(sport,feed.country,feed.competition,feed.season||"current")!==object.key) throw new Error("invalid feed");
      // The parser sets updatedAt to now on ingestion. Never refresh a stored live timestamp on read.
      const asOf=typeof raw.updatedAt==="string"?raw.updatedAt:null;
      const countryCode=countryCodeFor(feed.country);
      const countryName=feed.country;
      const key=object.key.slice(`sports-live-official/v1/${sport}/`.length);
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
        const base={id,competition:feed.competition,round:m.round,competitionMeta:{countryCode,countryName},sourceName:feed.sourceName,sourceUrl:feed.sourceUrl};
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
      read++;
    }));
    const failed=settled.filter(r=>r.status==="rejected").length;
    if(failed) {partial=true;warnings.push(`Imports officiels : ${failed} fiche(s) illisible(s).`);}
    if(listing.truncated) warnings.push("Imports officiels : aperçu limité à 24 fiches ; autres compétitions accessibles par leur fiche dédiée.");
  } catch {partial=true;warnings.push("Imports officiels : inventaire R2 indisponible.");}
  results.sort((a,b)=>String(b.playedOn||"").localeCompare(String(a.playedOn||""))||a.id.localeCompare(b.id));
  fixtures.sort((a,b)=>String(a.startsAt||a.date||"").localeCompare(String(b.startsAt||b.date||""))||a.id.localeCompare(b.id));
  if(results.length>3000||fixtures.length>3000||live.length>500) {partial=true;warnings.push("Imports officiels : volume de l’aperçu limité ; consulter les fiches compétition pour la suite.");}
  return {live:live.slice(0,500),fixtures:fixtures.slice(0,3000),results:results.slice(0,3000),warnings,read,partial};
}
