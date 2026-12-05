import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {onRequest} from '../functions/api/challenge/leaderboard/[[path]].ts';
import {CONTEXT_MODES,contextRules,contextKey,parseContextKey,replayContextMatch,contextEngineConfig,localContextEvidence} from '../src/lib/challengeContextOnline.ts';
import {arcadeObjectives,currentArcadePlayer,evaluateArcadeProgress,arcadeTerritories} from '../src/lib/challengeArcadeEngine.ts';
const base=mode=>({mode,playerCount:2,rounds:2,line:20,...(mode==='architects-duel'?{assignments:[[20,19,18],[1,2,3]]}:{})});
function evidence(r,misses=0){const out=[];let prefix=[];const config=contextEngineConfig(r),ids=Array.from({length:r.playerCount},(_,i)=>'p'+i);for(let i=0;i<500;i++){const pid=currentArcadePlayer(prefix,ids,config);if(pid===null)break;const slot=ids.indexOf(pid),p=evaluateArcadeProgress(prefix.filter(h=>h.pid===pid),config,prefix,pid);let d={slot,zone:'D',segment:slot?19:20};if(i<misses)d={slot,zone:'MISS',segment:null,...(r.mode==='revenge'?{intendedSegment:20,intendedZone:'D'}:{})};else if(r.mode==='architects-duel'||r.mode==='perfect-relay'){const obj=p.current;d={slot,zone:obj.zone==='S'?'G':obj.zone,segment:obj.segment};}else if(r.mode==='revenge'&&i%3===0)d={slot,zone:'MISS',segment:null,intendedSegment:20,intendedZone:'D'};else if(r.mode==='exact-copy')d={slot,zone:'T',segment:20};out.push(d);prefix.push({pid,zone:d.zone,segment:d.segment,...(d.intendedSegment?{intendedSegment:d.intendedSegment,intendedZone:d.intendedZone}:{})});}assert.equal(currentArcadePlayer(prefix,ids,config),null);return out;}
for(const mode of CONTEXT_MODES){for(const count of [2,3,8]){const raw={...base(mode),playerCount:count,rounds:5,...(mode==='architects-duel'?{assignments:Array.from({length:count},(_,i)=>[i+1,19,18])}:{})};const r=contextRules(raw),key=contextKey(r),log=evidence(r,1);assert.deepEqual(parseContextKey(key),r);assert.equal(parseContextKey(key+'x'),null);const {report}=replayContextMatch(r,log);assert.equal(report.complete,true);assert.equal(report.darts,log.length);assert.equal(report.rows.reduce((s,x)=>s+x.darts,0),log.length);assert.throws(()=>replayContextMatch(r,log.slice(0,-1)),/incomplet/);assert.throws(()=>replayContextMatch(r,[...log,log[0]]),/hors tour/);assert.throws(()=>replayContextMatch(r,[{...log[0],slot:1},...log.slice(1)]),/hors tour/);assert.throws(()=>replayContextMatch(r,[{...log[0],zone:'D',segment:21},...log.slice(1)]));const local=localContextEvidence(contextEngineConfig(r),Array.from({length:count},(_,i)=>'p'+i),log.map(({slot,...h})=>({pid:'p'+slot,...h})));assert.deepEqual(local.rules,r);assert.deepEqual(local.entries,log);}}
const relay=contextRules(base('perfect-relay'));assert.notEqual(contextKey(relay),contextKey({...relay,line:19}));assert.notEqual(contextKey(relay),contextKey({...relay,playerCount:3}));assert.equal(replayContextMatch(relay,evidence(relay)).report.darts,2);assert.equal(replayContextMatch(relay,evidence(relay,2)).report.darts,4);
const architects=contextRules(base('architects-duel'));assert.notEqual(contextKey(architects),contextKey({...architects,assignments:[[1,2,3],[20,19,18]]}));
const sql=new DatabaseSync(':memory:');const all=readFileSync(new URL('../cloudflare/challenge-leaderboard-d1.sql',import.meta.url),'utf8'),migration=readFileSync(new URL('../cloudflare/challenge-online-p8.sql',import.meta.url),'utf8');sql.exec(all.slice(0,all.indexOf('-- P8:')));sql.exec(migration);sql.exec(migration);const p10=readFileSync(new URL("../cloudflare/challenge-online-p10.sql",import.meta.url),"utf8");sql.exec(p10);sql.exec(p10);
const db={prepare(text){const statement=sql.prepare(text);let args=[];const numbered=/\?\d+/.test(text);return {bind(...values){args=numbered?[Object.fromEntries(values.map((v,i)=>[String(i+1),v??null]))]:values.map(v=>v??null);return this},async first(){return statement.get(...args)??null},async all(){return {results:statement.all(...args)}},async run(){return {meta:statement.run(...args)}}}},async batch(statements){sql.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
const oldFetch=globalThis.fetch;globalThis.fetch=async (url,options)=>new Response(JSON.stringify({id:options.headers.authorization.slice(7)}),{status:200});
const env={CHALLENGE_DB:db,SUPABASE_URL:'https://auth.test',SUPABASE_ANON_KEY:'test'};
async function call(uid,route,body,query={}){const req=new Request('https://app.test/api/challenge/leaderboard/'+route+'?'+new URLSearchParams(query),{method:body===undefined?'GET':'POST',headers:{...(uid?{authorization:'Bearer '+uid}:{}),'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});const r=await onRequest({request:req,env,params:{path:route.split('/')}});return {status:r.status,...await r.json()};}
const act=(uid,action,body)=>call(uid,'context-rooms/'+action,{...body,expectedUserId:uid});
try{
 assert.equal((await call(null,'context-rooms')).status,401);
 for(const mode of CONTEXT_MODES){const r=contextRules(base(mode)),entries=evidence(r);const local={rules:r,entries,expectedUserId:'alice',matchId:'local-'+mode,publisher:'Alice',publicConsent:true,score:999999};
  assert.equal((await call('bob','context-matches/publish-local',local)).status,403);
  assert.equal((await call('alice','context-matches/publish-local',{...local,publicConsent:false})).status,400);
  const saved=await call('alice','context-matches/publish-local',local);assert.equal(saved.ok,true,JSON.stringify(saved));assert.deepEqual(saved.report,replayContextMatch(r,entries).report);
  assert.equal((await call('alice','context-matches/publish-local',local)).id,saved.id);
  assert.equal((await call('alice','context-matches/publish-local',{...local,entries:entries.slice(0,-1)})).status,400);
  const list=await call('bob','context-matches',undefined,{mode,source:'local'});assert.equal(list.rows.length,1);assert.equal(list.rows[0].mine,false);assert.equal(list.rows[0].publisher,'Alice');assert.equal(JSON.stringify(list).includes('owner_user_id'),false);assert.equal(JSON.stringify(list).includes('local-'+mode),false);
  assert.equal((await call('bob','context-matches/remove',{expectedUserId:'bob',id:saved.id})).status,403);
  const first=await act('alice','create',{rules:r,creationId:'create-'+mode,name:'Alice'});assert.equal(first.ok,true,JSON.stringify(first));const code=first.room.code;assert.equal((await act('alice','create',{rules:r,creationId:'create-'+mode,name:'Alice'})).room.code,code);
  assert.equal((await call('outsider','context-rooms/detail',undefined,{code})).status,403);
  const second=await act('bob','join',{code,name:'Bob'});assert.equal(second.ok,true,JSON.stringify(second));assert.equal(second.room.mySlot,1);assert.equal((await act('outsider','join',{code,name:'Out'})).status,409);
  assert.equal((await call('bob','context-rooms')).rooms.some(x=>x.code===code),true);assert.equal((await call('outsider','context-rooms')).rooms.length,0);
  assert.equal((await act('bob','start',{code,revision:second.room.revision})).status,403);
  let current=second.room;
  if(mode==='architects-duel'){
   assert.equal((await act('alice','start',{code,revision:current.revision})).status,409);
   let v=await act('alice','assign',{code,revision:current.revision,targets:r.assignments[1]});assert.equal(v.ok,true,JSON.stringify(v));current=v.room;
   v=await act('bob','assign',{code,revision:current.revision,targets:r.assignments[0]});assert.equal(v.ok,true,JSON.stringify(v));current=v.room;
  }
  let v=await act('alice','start',{code,revision:current.revision});assert.equal(v.ok,true,JSON.stringify(v));current=v.room;assert.deepEqual(current.rules,r);assert.equal(current.report.activeSlot,0);
  assert.equal((await act('bob','hit',{code,revision:current.revision,dart:entries[0]})).status,403);
  assert.equal((await act('alice','publish',{code,publicConsent:true})).status,403);
  for(const [i,dart] of entries.entries()){
    const uid=dart.slot===0?'alice':'bob';assert.equal(current.report.activeSlot,dart.slot);const revision=current.revision;
    v=await act(uid,'hit',{code,revision,dart:{...dart,slot:99}});assert.equal(v.ok,true,JSON.stringify(v));current=v.room;assert.equal(current.report.darts,i+1);
    assert.equal((await act(uid,'hit',{code,revision,dart})).status,409);
    if(i===0&&current.status==='playing'){const other=uid==='alice'?'bob':'alice';assert.equal((await act(other,'undo',{code,revision:current.revision})).status,403);const undoRev=current.revision;const undone=await act(uid,'undo',{code,revision:undoRev});assert.equal(undone.ok,true,JSON.stringify(undone));assert.equal(undone.room.report.darts,0);assert.equal((await act(uid,'undo',{code,revision:undoRev})).status,409);const again=await act(uid,'hit',{code,revision:undone.room.revision,dart});assert.equal(again.ok,true);current=again.room;}
  }
  assert.equal(current.status,'finished');assert.equal((await act(entries.at(-1).slot===0?'alice':'bob','undo',{code,revision:current.revision})).status,403);assert.deepEqual(current.report,saved.report);assert.equal((await call('bob','context-matches',undefined,{mode,source:'room'})).rows.length,0);
  assert.equal((await act('bob','publish',{code,publicConsent:true})).status,403);
  const published=await act('alice','publish',{code,publicConsent:true});assert.equal(published.ok,true,JSON.stringify(published));assert.equal(published.room.published,true);
  assert.equal((await act('alice','publish',{code,publicConsent:true})).id,published.id);
  const publicRows=await call('bob','context-matches',undefined,{mode,source:'room',key:contextKey(r)});assert.equal(publicRows.rows.length,1);assert.equal(publicRows.rows[0].id,published.id);assert.equal(JSON.stringify(publicRows).includes(code),false);assert.equal(JSON.stringify(publicRows).includes('Bob'),false);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM challenge_best_scores').get().n,0,'no contextual score in the individual leaderboard');
 }
 // Distinct relay rules and sources; same-key attempts ordered by total darts.
 const fast=await call('charlie','context-matches/publish-local',{expectedUserId:'charlie',rules:relay,entries:evidence(relay),matchId:'relay-fast',publisher:'Charlie',publicConsent:true});assert.equal(fast.ok,true);
 const slow=await call('charlie','context-matches/publish-local',{expectedUserId:'charlie',rules:relay,entries:evidence(relay,3),matchId:'relay-slow',publisher:'Charlie',publicConsent:true});assert.equal(slow.ok,true);
 const rankings=await call('alice','context-matches',undefined,{mode:'perfect-relay',source:'local',key:contextKey(relay)});assert.equal(rankings.ranked,true);assert.deepEqual(rankings.rows.map(x=>x.report.darts),[2,2,5]);assert.deepEqual(rankings.rows.map(x=>x.rank),[1,2,3]);
 assert.equal((await call('alice','context-matches',undefined,{mode:'revenge',source:'local',key:contextKey(relay)})).status,400);
 // P9: publication periods use UTC boundaries, retain source/rule isolation, and rerank within the period.
 sql.prepare('UPDATE challenge_context_matches SET created_at=? WHERE id=?').run('2000-01-01T00:00:00.000Z',fast.id);
 for(const period of ['week','month','year']){
  const filtered=await call('alice','context-matches',undefined,{mode:'perfect-relay',source:'local',key:contextKey(relay),period});
  assert.equal(filtered.ok,true,JSON.stringify(filtered));assert.equal(filtered.ranked,true);
  assert.deepEqual(filtered.rows.map(x=>x.report.darts),[2,5]);assert.deepEqual(filtered.rows.map(x=>x.rank),[1,2]);
  assert.equal(filtered.rows.some(x=>x.id===fast.id),false);
 }
 assert.equal((await call('alice','context-matches',undefined,{mode:'perfect-relay',source:'local',key:contextKey(relay),period:'all'})).rows.length,3);
 assert.equal((await call('alice','context-matches',undefined,{mode:'perfect-relay',source:'room',key:contextKey(relay),period:'week'})).rows.length,1);
 assert.equal((await call('alice','context-matches',undefined,{mode:'perfect-relay',source:'local',period:'invalid'})).status,400);

 assert.equal((await call('charlie','context-matches/remove',{expectedUserId:'charlie',id:fast.id})).ok,true);
 const lobby=await act('alice','create',{rules:{...base('exact-copy'),playerCount:3},creationId:'leave-cancel',name:'Alice'});const b=await act('bob','join',{code:lobby.room.code,name:'Bob'});const c=await act('charlie','join',{code:lobby.room.code,name:'Charlie'});assert.equal((await act('bob','leave',{code:lobby.room.code,revision:c.room.revision})).ok,true);assert.equal((await call('bob','context-rooms/detail',undefined,{code:lobby.room.code})).status,403);const a=await call('alice','context-rooms/detail',undefined,{code:lobby.room.code});assert.equal(a.room.members.length,2);assert.equal(a.room.members[1].name,'Charlie');assert.equal((await act('alice','cancel',{code:lobby.room.code,revision:a.room.revision})).room.status,'cancelled');
 const cancelled=await call('alice','context-rooms',undefined,{status:'cancelled'});assert.equal(cancelled.ok,true);assert.equal(cancelled.rooms.length,1);assert.equal(cancelled.rooms[0].code,lobby.room.code);
 const finished=await call('alice','context-rooms',undefined,{status:'finished'});assert.equal(finished.rooms.length,4);assert.equal(finished.hasMore,true);assert.ok(finished.rooms.every(x=>x.status==='finished'));
 assert.equal((await call('alice','context-rooms',undefined,{status:'finished',page:1})).rooms.length,1);
 assert.equal((await call('outsider','context-rooms',undefined,{status:'cancelled'})).rooms.length,0);
 assert.equal((await call('alice','context-rooms',undefined,{status:'bogus'})).status,400);
 const notes=await call('alice','context-rooms/notifications');assert.equal(notes.ok,true);assert.equal(notes.userId,'alice');assert.ok(notes.unread>=6);const event=notes.events[0];assert.equal((await call('outsider','context-rooms/notifications')).unread,0);
 assert.equal((await call('bob','context-rooms/notifications/read',{expectedUserId:'alice',code:event.code,kind:event.kind})).status,403);
 assert.equal((await call('outsider','context-rooms/notifications/read',{expectedUserId:'outsider',code:event.code,kind:event.kind})).ok,true);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM challenge_context_notification_reads WHERE user_id=?').get('outsider').n,0);
 assert.equal((await call('alice','context-rooms/notifications/read',{expectedUserId:'alice',code:event.code,kind:event.kind})).ok,true);
 assert.equal((await call('alice','context-rooms/notifications')).unread,notes.unread-1);
 assert.equal((await call('alice','context-rooms/notifications/read',{expectedUserId:'alice',code:event.code,kind:event.kind})).ok,true);
 assert.equal((await call('alice','context-rooms/notifications')).unread,notes.unread-1);
 assert.equal((await call('alice','context-matches',undefined,{mode:'perfect-relay',country:'FR'})).rows.length,0);
 assert.equal((await call('alice','context-matches',undefined,{mode:'perfect-relay',country:'FRA'})).status,400);
 sql.prepare(`INSERT INTO challenge_best_scores(objective_key,scope_key,user_id,country_code,target,rule,visits,best_match_id) VALUES('test','public','alice','FR','20','all',1,'x')`).run();
 const geo=await call('alice','context-matches',undefined,{mode:'perfect-relay',country:'FR'});assert.equal(geo.rows.length,1);assert.equal(geo.rows[0].countryCode,'FR');assert.deepEqual(geo.countries,['FR']);
 // The latest meaningful state supersedes earlier events; no shot-level alerts.
 const nRoom=await act('alice','create',{rules:base('exact-copy'),creationId:'notice-states',name:'Alice'});
 assert.equal((await call('alice','context-rooms/notifications')).events.some(e=>e.code===nRoom.room.code),false);
 const nJoin=await act('bob','join',{code:nRoom.room.code,name:'Bob'});
 assert.equal((await call('alice','context-rooms/notifications')).events.find(e=>e.code===nRoom.room.code)?.kind,'ready');
 const nStart=await act('alice','start',{code:nRoom.room.code,revision:nJoin.room.revision});assert.equal(nStart.ok,true);
 assert.equal((await call('bob','context-rooms/notifications')).events.find(e=>e.code===nRoom.room.code)?.kind,'playing');
 assert.equal((await act('alice','cancel',{code:nRoom.room.code,revision:nStart.room.revision})).ok,true);
 assert.equal((await call('bob','context-rooms/notifications')).events.find(e=>e.code===nRoom.room.code)?.kind,'cancelled');
 const ownPublication=await call('bob','context-matches/publish-local',{expectedUserId:'bob',rules:relay,entries:evidence(relay),matchId:'bob-relay',publisher:'Bob',publicConsent:true});assert.equal(ownPublication.ok,true);
 // P10 account purge: unrelated rooms remain; shared private journals are removed; anonymous reports published by others remain.
 const unrelated=await act('outsider','create',{rules:base('exact-copy'),creationId:'other-room',name:'Other'});assert.equal(unrelated.ok,true);
 assert.equal((await call('bob','context-rooms/purge-account',{expectedUserId:'alice',confirm:true})).status,403);
 assert.equal((await call('bob','context-rooms/purge-account',{expectedUserId:'bob',confirm:false})).status,400);
 assert.equal((await call('bob','context-rooms/purge-account',{expectedUserId:'bob',confirm:true})).ok,true);
 assert.equal((await call('bob','context-rooms/purge-account',{expectedUserId:'bob',confirm:true})).ok,true);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM challenge_context_rooms WHERE state_json LIKE '%bob%'").get().n,0);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM challenge_context_members WHERE user_id='bob'").get().n,0);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM challenge_context_matches WHERE owner_user_id='bob'").get().n,0);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM challenge_context_matches WHERE source='room' AND owner_user_id='alice'").get().n,5);
 assert.equal((await call('outsider','context-rooms/detail',undefined,{code:unrelated.room.code})).ok,true);
 assert.equal((await call('alice','context-matches',undefined,{mode:'perfect-relay',source:'local'})).rows.length,2);



}finally{globalThis.fetch=oldFetch;sql.close()}
console.log('P10: notifications ready/playing/finished/cancelled, authenticated read state, country filtering and account-scoped room purge OK.');
console.log('P8: five contextual engines, 2/3/8 participants, match replay, private rooms, contracts, turn authentication, stale revisions, publication, anonymity, relay ordering, deletion and idempotent migration OK.');
