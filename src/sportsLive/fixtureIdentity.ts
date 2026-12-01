/** Match identities are provider-scoped. Fallback array indices are not IDs. */
type Player = { id?: string|null; name?: string|null; score?: number|null };
type Row = { id?:string|null; sourceName?:string|null; competition?:string|null; round?:string|null; startsAt?:string|null; date?:string|null; players?:Player[]; winner?:Player; loser?:Player };
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
const provider=(r:Row)=>text(r.sourceName).toLowerCase();
export function stableFixtureMatchId(row:Row, kind:'fixture'|'result'|'live'):string|null {
 const source=provider(row), id=text(row.id);
 if(!id)return null;
 if(id.startsWith("managed-"))return JSON.stringify(["managed",id]);
 if(source==="table tennis api"&&!/^tt-(?:result-)?\d+$/.test(id))return JSON.stringify([source,id]);
 if(source==='dartconnect' && id.startsWith('dartconnect-match-'))return JSON.stringify([source,id]);
 if(source==='dartsapi' && !/^darts-(?:result-)?\d+$/.test(id))return JSON.stringify([source,id]);
 if(source==='dartup'){
   const prefix=kind==='result'?'dartup-':`dartup-${kind}-`;
   if(id.startsWith(prefix)){
     const key=id.slice(prefix.length);
     // Older exports used an index (or index + date) if an ID was absent.
     if(key && !/^\d+(?:-\d{4}-\d{2}-\d{2}.*)?$/.test(key))return JSON.stringify([source,key]);
   }
 }
 return null;
}
export function fixtureIdentityKey(row:Row):string {
 const stable=stableFixtureMatchId(row,'fixture');
 if(stable)return stable;
 if(text(row.id).startsWith('managed-'))return JSON.stringify(['managed',text(row.id)]);
 const players=(row.players||[]).map(p=>text(p.id)?['id',text(p.id)]:['name',text(p.name).toLowerCase()]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 return JSON.stringify([provider(row),text(row.competition).toLowerCase(),text(row.round).toLowerCase(),text(row.startsAt)||text(row.date),players]);
}
export function withoutFinishedFixtures<T extends Row>(fixtures:readonly T[], results:readonly Row[], live:readonly Row[]=[]):T[] {
 const done=new Set([...results.filter(r=>[r.winner?.score,r.loser?.score].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0)).map(r=>stableFixtureMatchId(r,'result')),...live.map(r=>stableFixtureMatchId(r,'live'))].filter(Boolean));
 return fixtures.filter(r=>{const id=stableFixtureMatchId(r,'fixture');return !id||!done.has(id);});
}
/** Do not attribute team fixtures or unverified/homonymous participants to a person. */
export function verifiedFixtureKeys(sport:string, fixture:Row, claims:readonly {sport:string;provider:string;external_id:string;status:string}[]):boolean {
 const source=provider(fixture);
 if(sport!=='darts'||!['dartconnect','dartup','dartsapi'].includes(source))return false;
 const ids=(fixture.players||[]).map(p=>text(p.id)).map(id=>/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$/.test(id)?id:"");
 if(ids.length!==2 || (ids[0]&&ids[0]===ids[1]))return false;
 return claims.some(c=>c.status==='verified'&&c.sport===sport&&c.provider===source&&!!text(c.external_id)&&ids.includes(c.external_id));
}
