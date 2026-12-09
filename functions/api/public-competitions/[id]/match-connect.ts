// @ts-nocheck
import {readRecord,sha} from '../index';
import {MAX_GUEST_REPORT_REQUEST} from '../../../../src/lib/matchConnect/guestPhotos';
import {guestLive} from './live';
import {isLiveEligible} from '../../../../src/lib/matchConnect/live';
import {guestPage} from '../../../../src/lib/matchConnect/guestPage';
import {makeGuestReport,guestConflict} from '../../../../src/lib/matchConnect/guestReports';
import {applyClaim,validateClaim,correctClaim} from '../../../../src/lib/matchConnect/claims';
import {prepareMatchResultCorrection} from '../../../../src/lib/tournaments/correctMatchResult';
import {PROVIDER_LABELS} from '../../../../src/lib/matchConnect/normalize';
const base='public-competitions/v1/';
const safeHeaders={'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY'};
const reply=(data:any,status=200)=>new Response(JSON.stringify(data),{status,headers:{...safeHeaders,'content-type':'application/json; charset=utf-8'}});
const fail=(message:string,status=400)=>{throw Object.assign(new Error(message),{status});};
async function guestTokens(ownerKey:string,inviteId:string){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(ownerKey),{name:'HMAC',hash:'SHA-256'},false,['sign']);const token=async(side:string)=>Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode('mss-match-guest-v1:'+inviteId+':'+side)))).map(x=>x.toString(16).padStart(2,'0')).join('');return {a:await token('a'),b:await token('b')};}
const getJSON=async(bucket:any,key:string)=>{const obj=await bucket.get(key);return obj?JSON.parse(await obj.text()):null;};
async function boundedJSON(request:Request){const max=MAX_GUEST_REPORT_REQUEST;if(Number(request.headers.get('content-length')||0)>max)fail('Rapport trop volumineux.',413);const reader=request.body?.getReader();if(!reader)fail('Requête vide.');let size=0;const chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();fail('Rapport trop volumineux.',413);}chunks.push(value);}const all=new Uint8Array(size);let offset=0;for(const c of chunks){all.set(c,offset);offset+=c.length;}try{return JSON.parse(new TextDecoder().decode(all));}catch{fail('JSON invalide.');}}
export const onRequestGet=async()=>{const nonce=crypto.randomUUID();return new Response(guestPage(nonce),{headers:{...safeHeaders,'content-type':'text/html; charset=utf-8','content-security-policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`}});};
export const onRequestPost=async({request,env,params}:any)=>{try{
 const id=String(params.id||''),matchId=new URL(request.url).searchParams.get('matchId')||'';
 if(!/^tour-public-[\da-f-]{36}$/.test(id)||!matchId||matchId.length>120)fail('Rencontre invalide.');
 const bucket=env.USER_DATA_BUCKET;if(!bucket)fail('Stockage R2 indisponible.',503);
 const raw=await readRecord(env,id);if(!raw)fail('Publication introuvable.',404);const record=JSON.parse(raw);
 const m=record.matches?.find((r:any)=>String(r.id)===matchId);if(!m)fail('Rencontre introuvable.',404);
 const key=base+id+'/guest-results/'+encodeURIComponent(matchId)+'/invite';
 const body=await boundedJSON(request);if(!body||typeof body!=='object')fail('Requête invalide.');
 const action=body.action, ownerKey=request.headers.get('x-competition-publish-key')||'';
 const owner=ownerKey.length>=60&&ownerKey.length<=100&&await sha(ownerKey)===record.secretHash;
 if(action==='claim'||action==='correct-claim'){
  if(!owner)fail('Clé organisateur requise.',403);
  if(String(record.tournament?.game?.mode).toLowerCase()!=='x01')fail('Rencontre X01 requise.',409);
  const claim=validateClaim(body.claim);
  if(claim.fixtureId!==matchId||claim.playerIds[0]!==String(m.aPlayerId)||claim.playerIds[1]!==String(m.bPlayerId))fail('Publication spectateur désynchronisée : adversaires modifiés.',409);
  if(['cancelled','canceled'].includes(String(m.status)))fail('Rencontre annulée.',409);
  if(action==='correct-claim'){
   if(!['done','finished'].includes(String(m.status)))fail('Publie d’abord le résultat existant avant de le corriger.',409);
   const before=body.previousScore;
   if(!Array.isArray(before)||before.length!==2)fail('Score précédent requis.');
   const publishedBefore=m.scoreA===before[0]&&m.scoreB===before[1];
   const publishedAfter=m.scoreA===claim.score[0]&&m.scoreB===claim.score[1];
   if(!publishedBefore&&!publishedAfter)fail('Le score publié a changé : actualise le tournoi.',409);
   if(publishedBefore){try{prepareMatchResultCorrection(record.matches,matchId,claim.score[0]>claim.score[1]?claim.playerIds[0]:claim.playerIds[1],String(record.tournament?.viewKind||''),true);}catch(e){fail(String(e.message),409);}}
  }else if(['done','finished'].includes(String(m.status))&&(m.scoreA!==claim.score[0]||m.scoreB!==claim.score[1]))fail('Le résultat publié diffère de la proposition.',409);
  const ledgerKey=base+id+'/match-connect-claims-v1.json';
  for(let retry=0;retry<5;retry++){
   const old=await bucket.get(ledgerKey);
   const ledger=old?JSON.parse(await old.text()):{version:1,claims:[]};
   if(action==='claim'){
    const existing=ledger.claims.find(c=>c.fixtureId===matchId);
    if(existing&&(existing.revision??0)!==(body.expectedRevision??0))fail('Version du résultat obsolète : actualise le tournoi.',409);
   }
   let next;try{next=action==='correct-claim'?correctClaim(ledger,claim,body.previousScore,body.expectedRevision):applyClaim(ledger,claim);}catch(e){fail(String(e.message),409);}
   if(!next.changed)return reply({ok:true,historyId:next.claim.historyId,revision:next.claim.revision??0});
   const serialized=JSON.stringify(next.ledger);
   if(new TextEncoder().encode(serialized).length>4_000_000)fail('Registre plein.',409);
   const saved=await bucket.put(ledgerKey,serialized,{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'}});
   if(saved)return reply({ok:true,historyId:next.claim.historyId,revision:next.claim.revision??0});
  }
  fail('Validation concurrente : actualise et réessaie.',409);
 }
 const invite=await getJSON(bucket,key);
 const reportKey=(inv:any,side:string)=>key+'/'+inv.id+'/'+side;
 const list=async(inv:any)=>{if(!inv)return [];return (await Promise.all(['a','b'].map(s=>getJSON(bucket,reportKey(inv,s))))).filter(Boolean);};
 const currentIds=[String(m.aPlayerId),String(m.bPlayerId)];
 const pending=()=>!['done','finished','cancelled'].includes(String(m.status))&&currentIds.every(x=>x&&x!=='__BYE__'&&x!=='__TBD__')&&currentIds[0]!==currentIds[1];
 const unchanged=(inv:any)=>inv.playerIds.every((x:string,i:number)=>x===currentIds[i]);
 if(['create','list','revoke','purge-photos'].includes(action)){
  if(!owner)fail('Clé organisateur requise.',403);
  if(action==='list'){const reports=await list(invite);const stale=!!invite&&!unchanged(invite);const active=!!invite&&!invite.revoked&&invite.expiresAt>Date.now()&&unchanged(invite)&&pending();return reply({ok:true,active,exists:!!invite,expiresAt:invite?.expiresAt||null,reports,stale,conflict:guestConflict(reports),...(active?{tokens:await guestTokens(ownerKey,invite.id)}:{})});}
  if(action==='purge-photos'){if(!invite||!['a','b'].includes(body.side))fail('Proposition introuvable.',404);const slot=reportKey(invite,body.side);const old=await bucket.get(slot);if(!old)fail('Proposition introuvable.',404);const report=JSON.parse(await old.text());delete report.photos;const saved=await bucket.put(slot,JSON.stringify(report),{onlyIf:{etagMatches:old.etag}});if(!saved)fail('Proposition modifiée, actualise.',409);return reply({ok:true});}
  if(action==='revoke'){if(invite)await bucket.put(key,JSON.stringify({...invite,revoked:true}));return reply({ok:true});}
  if(!pending()||String(record.tournament?.game?.mode).toLowerCase()!=='x01')fail('Rencontre X01 à jouer requise.',409);
  if(invite)fail('Une invitation existe déjà. Actualise les liens ou consulte les propositions.',409);
  if(!Array.isArray(body.playerIds)||body.playerIds.length!==2||!body.playerIds.every((x:any,i:number)=>x===currentIds[i]))fail('Publication spectateur désynchronisée. Actualise le tournoi.',409);
  const names=currentIds.map(pid=>String(record.tournament.players?.find((p:any)=>p.id===pid)?.name||''));
  if(names.some(n=>!n)||names[0].trim().toLowerCase()===names[1].trim().toLowerCase())fail('Deux noms distincts sont nécessaires.',409);
  const bestOf=body.bestOf;if(!Number.isInteger(bestOf)||bestOf<1||bestOf>99||bestOf%2!==1)fail('BO invalide.');
  const inviteId=crypto.randomUUID(),tokens=await guestTokens(ownerKey,inviteId),newInvite={id:inviteId,expiresAt:Date.now()+24*60*60*1000,revoked:false,names,playerIds:currentIds,bestOf,hashes:{a:await sha(tokens.a),b:await sha(tokens.b)}};
  // Conditional replacement protects against concurrent organizer requests.
  const old=await bucket.head(key);if(Boolean(old)!==Boolean(invite))fail('Invitation modifiée, actualise.',409);
  if(invite){const current=await getJSON(bucket,key);if(current?.id!==invite.id||current?.revoked!==invite.revoked)fail('Invitation modifiée, actualise.',409);}
  const put=await bucket.put(key,JSON.stringify(newInvite),{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'}});if(!put)fail('Invitation modifiée, actualise.',409);
  return reply({ok:true,tokens,expiresAt:newInvite.expiresAt});
 }
 if(!['info','submit','live-state','live-publish'].includes(action))fail('Action inconnue.');
 const token=request.headers.get('x-mss-guest-token')||'';if(token.length!==64||!invite||invite.revoked||invite.expiresAt<=Date.now()||!unchanged(invite)||!pending())fail('Lien expiré, révoqué ou rencontre modifiée.',403);
 const hash=await sha(token),side=hash===invite.hashes.a?'a':hash===invite.hashes.b?'b':null;if(!side)fail('Lien invalide.',403);
 const slot=reportKey(invite,side);
 const liveEnabled=String(record.tournament?.game?.mode||'').toLowerCase()==='x01'&&isLiveEligible(m)&&m.matchConnectLiveFormat?.unit==='legs'&&m.matchConnectLiveFormat.bestOf===invite.bestOf;
 if(action==='info')return reply({ok:true,names:invite.names,bestOf:invite.bestOf,side,submitted:!!await bucket.head(slot),providers:Object.entries(PROVIDER_LABELS),liveEnabled});
 if(action==='live-state'||action==='live-publish'){
  if(!liveEnabled)fail('LIVE indisponible pour cette rencontre. Contacte l’organisateur.',409);
  if(new TextEncoder().encode(JSON.stringify(body)).length>4096)fail('Requête LIVE trop volumineuse.',413);
  const recheck=async()=>{
   const current=await getJSON(bucket,key);
   if(!current||current.id!==invite.id||current.revoked||current.expiresAt<=Date.now()||current.hashes?.[side]!==hash||!unchanged(current)||await bucket.head(slot))fail('Lien fermé ou résultat déjà transmis.',403);
   const latestRaw=await readRecord(env,id),latest=latestRaw?JSON.parse(latestRaw):null;
   const f=latest?.matches?.find(row=>String(row.id)===matchId);
   if(String(latest?.tournament?.game?.mode||'').toLowerCase()!=='x01'||!isLiveEligible(f)||String(f.aPlayerId)!==currentIds[0]||String(f.bPlayerId)!==currentIds[1]||(Number(f.updatedAt)||0)!==(Number(m.updatedAt)||0)||f.matchConnectLiveFormat?.unit!=='legs'||f.matchConnectLiveFormat.bestOf!==invite.bestOf)fail('Rencontre modifiée : actualise le lien.',409);
  };
  await recheck();
  return reply(await guestLive({bucket,id,fixture:m,body,side,recheck}));
 }
 const report=makeGuestReport(body,invite,side);
 const current=await getJSON(bucket,key);if(current?.id!==invite.id||current.revoked||current.expiresAt<=Date.now())fail('Lien révoqué ou expiré.',403);
 const saved=await bucket.put(slot,JSON.stringify(report),{onlyIf:{etagDoesNotMatch:'*'}});if(!saved)fail('Résultat déjà transmis.',409);
 return reply({ok:true},201);
 }catch(e:any){return reply({ok:false,error:String(e?.status?e.message:e instanceof SyntaxError?'JSON invalide.':e?.message||'Transmission indisponible.').slice(0,200)},e?.status||400);}};
