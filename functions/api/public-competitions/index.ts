// @ts-nocheck
// MSS competitions spectator snapshot: public read-only; publish/edit requires secret.
// This endpoint uses the same DC_SYNC KV binding as the existing viewer feature.
interface Env { DC_SYNC?: KVNamespace }
const ttl = 60 * 60 * 24 * 90;
const headers = { 'content-type':'application/json; charset=utf-8','cache-control':'no-store','access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS','access-control-allow-headers':'content-type,x-competition-publish-key' };
const reply = (data:any, code=200)=>new Response(JSON.stringify(data),{status:code,headers});
export const onRequestOptions: PagesFunction<Env> = async ()=>new Response(null,{status:204,headers});
const clean = (x:any,max=100)=>String(x??'').slice(0,max);
const publicData = (incoming:any)=>{
  const t=incoming?.tournament||{};
  const players=Array.isArray(t.players)?t.players.slice(0,512):[];
  const matches=Array.isArray(incoming?.matches)?incoming.matches.slice(0,5000):[];
  const safeTournament={
    id:clean(t.id,100),name:clean(t.name,180),status:clean(t.status,30),
    source:'online',competitionScope:'online',kind:clean(t.kind||'tournament',30),
    viewKind:clean(t.viewKind||'groups_ko',30),createdAt:Number(t.createdAt)||Date.now(),
    updatedAt:Date.now(),publicView:{enabled:true,showParticipants:true,showStandings:true,showStats:true},
    game:{mode:clean(t.game?.mode||'x01',60),rules:t.game?.rules||{}},
    meta:{poolStandingsRules:t.meta?.poolStandingsRules||null,placementPlaces:t.meta?.placementPlaces||[],qualifiersPerGroup:t.meta?.qualifiersPerGroup||2},
    stages:Array.isArray(t.stages)?t.stages.map((s:any)=>({id:clean(s.id,40),role:clean(s.role,40),type:clean(s.type,30),groups:Number(s.groups)||0,qualifiersPerGroup:Number(s.qualifiersPerGroup)||0,standingsRules:s.standingsRules||null,rounds:Number(s.rounds)||1})):[],
    repechage:t.repechage?{enabled:!!t.repechage.enabled,name:clean(t.repechage.name,80),format:clean(t.repechage.format,50),reentryFromMain:clean(t.repechage.reentryFromMain,30)}:{enabled:false},
    players:players.map((p:any)=>({id:clean(p.id,100),name:clean(p.name,100),avatarUrl:typeof p.avatarUrl==='string' && /^https:\/\//.test(p.avatarUrl)?p.avatarUrl.slice(0,800):null,
      avatarDataUrl:typeof p.avatarDataUrl==='string' && p.avatarDataUrl.startsWith('data:image/') && p.avatarDataUrl.length<45000?p.avatarDataUrl:null}))
  };
  const safeMatches=matches.map((m:any)=>({id:clean(m.id,120),tournamentId:clean(m.tournamentId,120),stageIndex:Number(m.stageIndex)||0,phase:clean(m.phase,24),groupIndex:Number.isInteger(m.groupIndex)?m.groupIndex:-1,
    roundIndex:Number(m.roundIndex)||0,orderIndex:Number(m.orderIndex)||0,aPlayerId:clean(m.aPlayerId,120),bPlayerId:clean(m.bPlayerId,120),status:clean(m.status,24),winnerId:clean(m.winnerId,120)||null,
    scoreA:m.scoreA??null,scoreB:m.scoreB??null,legsA:m.legsA??null,legsB:m.legsB??null,setsA:m.setsA??null,setsB:m.setsB??null,
    aFromMatchId:clean(m.aFromMatchId,120)||null,bFromMatchId:clean(m.bFromMatchId,120)||null,aFromLoserMatchId:clean(m.aFromLoserMatchId,120)||null,bFromLoserMatchId:clean(m.bFromLoserMatchId,120)||null,
    nextMatchId:clean(m.nextMatchId,120)||null,nextSlot:m.nextSlot||null,placementRank:m.placementRank||null,
    aSeedLabel:clean(m.aSeedLabel,100)||null,bSeedLabel:clean(m.bSeedLabel,100)||null,
    updatedAt:Number(m.updatedAt)||0,resultData:m.resultData?{summary:m.resultData.summary||m.resultData.payload?.summary||null}:null}));
  return {tournament:safeTournament,matches:safeMatches,updatedAt:Date.now()};
};
const sha=async(raw:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))).map(x=>x.toString(16).padStart(2,'0')).join('');
export const onRequestPost: PagesFunction<Env> = async ({request,env})=>{
  if(!env?.DC_SYNC) return reply({ok:false,error:'Publication indisponible : liaison KV DC_SYNC absente sur Cloudflare Pages.'},503);
  try {
    const data=await request.json();
    const snapshot=publicData(data);
    if(!snapshot.tournament.name || !snapshot.tournament.players.length) return reply({ok:false,error:'Nom et participants obligatoires'},400);
    const id='tour-public-'+crypto.randomUUID();
    const key=crypto.randomUUID()+crypto.randomUUID();
    const record={...snapshot,secretHash:await sha(key),publicId:id};
    await env.DC_SYNC.put('competition:'+id,JSON.stringify(record),{expirationTtl:ttl});
    return reply({ok:true,id,key,updatedAt:record.updatedAt},201);
  }catch(e:any){return reply({ok:false,error:clean(e?.message||'Publication impossible',250)},500)}
};
export {publicData,sha,reply,ttl};
