import { httpsUrl, identity, type Provider, type Config } from './core.ts';
const path=/^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*$/;
const param=/^[A-Za-z][A-Za-z0-9_-]{0,40}$/;
export type HistoryConfig={url:string;itemsField:string;cursorField?:string;cursorParam?:string;limitParam?:string;sinceParam?:string;mapping?:Record<string,string>};
// Only administrator-configured, approved URLs and field mappings are accepted.
export function loadHistoryConfig(raw:string):HistoryConfig|null{
 try{const c=JSON.parse(raw);if(c.partnerApproved!==true||c.readOnly!==true||!path.test(c.itemsField||''))return null;
 if(Boolean(c.cursorField)!==Boolean(c.cursorParam)||c.cursorField&&!path.test(c.cursorField))return null;
 const keys=[c.cursorParam,c.limitParam,c.sinceParam].filter(x=>x!=null);if(keys.some(x=>typeof x!=='string'||!param.test(x))||new Set(keys).size!==keys.length)return null;
 if(c.mapping!=null){const required=['id','status','mode','unit','players','playerId','playerName','playerScore'];if(typeof c.mapping!=='object'||required.some(k=>!path.test(c.mapping[k]||''))||Object.values(c.mapping).some(x=>typeof x!=='string'||!path.test(x)))return null;}
 return {url:httpsUrl(c.url),itemsField:c.itemsField,cursorField:c.cursorField,cursorParam:c.cursorParam,limitParam:c.limitParam,sinceParam:c.sinceParam,mapping:c.mapping};}catch{return null;}
}
function get(o:unknown,p:string|undefined):unknown{if(!p)return undefined;for(const k of p.split('.')){if(!o||typeof o!=='object'||!Object.hasOwn(o,k))return undefined;o=(o as Record<string,unknown>)[k];}return o;}
function obj(o:unknown):Record<string,unknown>{if(!o||typeof o!=='object'||Array.isArray(o))throw Error('Invalid object');return o as Record<string,unknown>;}
function number(v:unknown,max:number,min=0){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw Error('Invalid number');return v;}
function text(v:unknown){if(typeof v!=='string'||!v.trim()||v.length>200)throw Error('Invalid text');return v.trim();}
function id(v:unknown){return text(typeof v==='number'&&Number.isSafeInteger(v)?String(v):v);}
function visits(v:unknown){if(!Array.isArray(v)||v.length>10000)throw Error('Invalid visits');return v.map(n=>number(n,180));}
function optional(v:unknown,key:string,fn:(v:unknown)=>unknown){return v==null?{}:{[key]:fn(v)};}
export function historyURL(c:HistoryConfig,cursor:unknown,since:unknown){const u=new URL(c.url);
 if(cursor!=null&&cursor!==''){if(!c.cursorParam||typeof cursor!=='string'||cursor.length>1024)throw Error('Invalid cursor');u.searchParams.set(c.cursorParam,cursor);}
 if(since!=null&&since!==''){if(typeof since!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(since)||!Number.isFinite(Date.parse(since)))throw Error('Invalid date');if(!c.sinceParam)throw Error('Date filter unavailable');u.searchParams.set(c.sinceParam,since);}
 if(c.limitParam)u.searchParams.set(c.limitParam,'20');return u.toString();}
// Portable feed or explicit field mapping. Never infer match mode, completion or score unit.
export function normalizeHistoryMatch(raw:unknown,provider:Provider,ownerExternalId:string,m?:Record<string,string>){
 let r=obj(raw);
 if(m){const players=get(r,m.players);if(!Array.isArray(players))throw Error('Invalid players');r={schema:'mss.match.v1',sport:'darts',mode:get(r,m.mode),status:get(r,m.status),scoreUnit:get(r,m.unit),externalMatchId:get(r,m.id),players:players.map(p=>({externalUserId:get(p,m.playerId),name:get(p,m.playerName),score:get(p,m.playerScore),visits:get(p,m.playerVisits),fastestLeg:get(p,m.playerFastestLeg)})),legs:get(r,m.legs)};}
 if(r.schema!=='mss.match.v1'||r.sport!=='darts'||r.mode!=='x01'||r.status!=='finished'||r.scoreUnit!=='legs'||!Array.isArray(r.players)||r.players.length!==2)throw Error('Unsupported match');
 const players=r.players.map(p=>{const x=obj(p);return {name:text(x.name),externalUserId:id(x.externalUserId),score:number(x.score,99),...optional(x.visits,'visits',visits),...optional(x.fastestLeg,'fastestLeg',v=>number(v,500,1))};});
 const a=players[0]!,b=players[1]!;if(a.externalUserId===b.externalUserId||a.score===b.score||!players.some(p=>p.externalUserId===ownerExternalId))throw Error('Invalid participants or result');
 let legs:unknown[]|undefined;
 if(r.legs!=null){if(!Array.isArray(r.legs)||r.legs.length>a.score+b.score||players.some(p=>Object.hasOwn(p,'visits')))throw Error('Invalid legs');const wins=[0,0];legs=r.legs.map(l=>{const x=obj(l);if(!Array.isArray(x.players)||x.players.length!==2)throw Error('Invalid leg players');if(x.winnerIndex!=null){const w=number(x.winnerIndex,1);wins[w]=(wins[w]||0)+1;}
 const ps=x.players.map(p=>{const y=obj(p);const vs=y.visits==null?undefined:visits(y.visits);const ds=y.darts==null?undefined:number(y.darts,500,1);if(vs?.length&&ds!=null&&ds>vs.length*3)throw Error('Invalid darts');return {...(vs?.length?{visits:vs}:{}),...(ds!=null?{darts:ds}:{})};});if(x.winnerIndex==null&&ps.every(p=>!Object.keys(p).length))throw Error('Empty leg');return {...optional(x.winnerIndex,'winnerIndex',v=>number(v,1)),players:ps};});if(wins[0]!>a.score||wins[1]!>b.score)throw Error('Invalid leg winners');}
 return {schema:'mss.match.v1',sport:'darts',mode:'x01',status:'finished',scoreUnit:'legs',provider,externalMatchId:id(r.externalMatchId),players,...(legs?.length?{legs}:{})};
}
export function historyPage(raw:unknown,c:HistoryConfig,provider:Provider,externalId:string){const items=get(raw,c.itemsField);if(!Array.isArray(items)||items.length>100)throw Error('Invalid history page');const matches=[];const seen=new Set<string>();let skipped=0;for(const row of items){try{const m=normalizeHistoryMatch(row,provider,externalId,c.mapping);if(seen.has(m.externalMatchId)){skipped++;continue;}seen.add(m.externalMatchId);matches.push(m);}catch{skipped++;}}const cursor=get(raw,c.cursorField);if(cursor!=null&&cursor!==''&&(typeof cursor!=='string'||cursor.length>1024))throw Error('Invalid next cursor');return {matches,nextCursor:typeof cursor==='string'&&cursor?cursor:null,skipped};}
export type Token={access_token:string;refresh_token:string|null;scope:string};
export function refreshedToken(raw:unknown,previous:Token,c:Config){const t=obj(raw);if(typeof t.access_token!=='string'||!t.access_token||t.access_token.length>16000||!/^bearer$/i.test(String(t.token_type||'')))throw Error('Invalid token');if(t.refresh_token!=null&&(typeof t.refresh_token!=='string'||!t.refresh_token||t.refresh_token.length>16000))throw Error('Invalid refresh token');const scope=typeof t.scope==='string'?t.scope:previous.scope;if(scope.split(/\s+/).some(s=>s&&!c.scope.split(/\s+/).includes(s)))throw Error('Unexpected scope');const ttl=Number(t.expires_in);return {token:{access_token:t.access_token,refresh_token:typeof t.refresh_token==='string'?t.refresh_token:previous.refresh_token,scope},expiresAt:Number.isFinite(ttl)&&ttl>0&&ttl<315360000?new Date(Date.now()+ttl*1000).toISOString():null};}

/** H7: a separate action makes older servers reject rather than archive an entire page. */
export function parseHistorySelection(value:unknown):string[]{
 if(!Array.isArray(value)||!value.length||value.length>100)throw Error('Invalid selection');
 const seen=new Set<string>();
 for(const id of value){if(typeof id!=='string'||!id.trim()||id.length>200||seen.has(id))throw Error('Invalid selected match');seen.add(id);}
 return [...seen];
}
export function selectHistoryPage<T extends {externalMatchId:string}>(matches:T[],ids:string[]):T[]{
 const byId=new Map(matches.map(m=>[m.externalMatchId,m]));
 if(ids.some(id=>!byId.has(id)))throw Error('Selection changed');
 return ids.map(id=>byId.get(id)!);
}
