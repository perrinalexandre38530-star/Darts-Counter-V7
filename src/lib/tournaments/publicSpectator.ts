/** Public spectator route is read-only. The publish key is never part of a URL/QR. */
export type PublicPublish = {id:string,key:string};
const path=(id='')=>`/api/public-competitions${id?'/'+encodeURIComponent(id):''}`;
const tokenKey=(id:string)=>`mss_public_tournament_write_${id}`;
async function parse(res:Response){const d=await res.json().catch(()=>({}));if(!res.ok||!d.ok)throw new Error(d.error||`HTTP ${res.status}`);return d;}
export async function publishSpectatorTournament(tournament:any,matches:any[]):Promise<PublicPublish>{
  const r=await parse(await fetch(path(),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tournament,matches})}));
  try{localStorage.setItem(tokenKey(String(r.id)),String(r.key));}catch{}
  return {id:String(r.id),key:String(r.key)};
}
export async function getSpectatorTournament(id:string){
  const r=await parse(await fetch(path(id),{cache:'no-store'}));
  return r.record as {tournament:any,matches:any[],updatedAt:number};
}
export async function syncSpectatorTournament(id:string,tournament:any,matches:any[]){
  let key='';try{key=localStorage.getItem(tokenKey(id))||'';}catch{}
  if(!key)throw new Error('Clé de publication manquante sur cet appareil');
  return parse(await fetch(path(id),{method:'PUT',headers:{'content-type':'application/json','x-competition-publish-key':key},body:JSON.stringify({tournament,matches})}));
}
