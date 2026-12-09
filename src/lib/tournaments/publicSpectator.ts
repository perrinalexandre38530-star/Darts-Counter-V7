import type {LiveEntry} from '../matchConnect/live';
/**
 * Publication R2 pour les spectateurs : lecture publique, écriture uniquement
 * avec une capacité aléatoire conservée chez l'organisateur, jamais dans le QR.
 */
export type PublicPublish = {id:string,key:string};
const path=(id='')=>`/api/public-competitions${id?'/'+encodeURIComponent(id):''}`;
const tokenKey=(id:string)=>`mss_public_tournament_write_${id}`;
const volatileKeys=new Map<string,string>();
async function parse(res:Response){const d=await res.json().catch(()=>({}));if(!res.ok||!d.ok)throw new Error(d.error||`HTTP ${res.status}`);return d;}
function saveKey(id:string,key:string){
  volatileKeys.set(id,key);
  try { localStorage.setItem(tokenKey(id),key); return; } catch {}
  try { sessionStorage.setItem(tokenKey(id),key); } catch {}
}
function readKey(id:string){
  if(volatileKeys.has(id))return volatileKeys.get(id)||'';
  try { const val=localStorage.getItem(tokenKey(id));if(val)return val; } catch {}
  try { return sessionStorage.getItem(tokenKey(id))||''; } catch {}
  return '';
}
export async function publishSpectatorTournament(tournament:any,matches:any[]):Promise<PublicPublish>{
  const r=await parse(await fetch(path(),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tournament,matches})}));
  const id=String(r.id||'');const key=String(r.key||'');
  if(!id.startsWith('tour-public-')||key.length<60)throw new Error('Publication incomplète : ID ou clé manquant');
  saveKey(id,key);
  return {id,key};
}
export async function getSpectatorTournament(id:string){
  const r=await parse(await fetch(path(id),{cache:'no-store'}));
  return r.record as {tournament:any,matches:any[],updatedAt:number;externalLive?:LiveEntry[]};
}
export async function syncSpectatorTournament(id:string,tournament:any,matches:any[]){
  const key=readKey(id);
  if(!key)throw new Error('Clé de publication manquante sur cet appareil : les scores ne peuvent pas être synchronisés.');
  return parse(await fetch(path(id),{method:'PUT',headers:{'content-type':'application/json','x-competition-publish-key':key},body:JSON.stringify({tournament,matches})}));
}

/** Never include this private write capability in the spectator URL or public snapshot. */
export function getSpectatorPublishKey(id:string):string {return /^tour-public-[\da-f-]{36}$/i.test(id)?readKey(id):"";}
