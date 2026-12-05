import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {onRequest} from '../functions/api/challenge/leaderboard/[[path]].ts';
import {onlineReplayRules,onlineReplayCode,replayGameConfig,onlineReplaySubmission,compareOnlineBenchmark} from '../src/lib/challengeOnlineReplay.ts';
import {arcadeOnlineEligible,arcadeOnlineKey} from '../src/lib/challengeArcadeOnline.ts';
import {CHALLENGE_ARCADE_CATALOG} from '../src/lib/challengeArcadeCatalog.ts';
import {impactKey,impactRules} from '../src/lib/challengeTripleImpact.ts';
import {chainOnlineTarget} from '../src/lib/challengeChains.ts';
import {fishConfigKey,fishCheckoutRoute} from '../src/lib/challengeFishTheFish.ts';

// Real API handler + SQLite implementation of D1's numbered binds.
// Supabase authentication and R2 I/O are mocked, not remote services.
const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../cloudflare/challenge-leaderboard-d1.sql',import.meta.url),'utf8'));
const db={prepare(text){const statement=sql.prepare(text);let args=[];const numbered=/\?\d+/.test(text);return {bind(...values){args=numbered?[Object.fromEntries(values.map((v,i)=>[String(i+1),v??null]))]:values.map(v=>v??null);return this},async first(){return statement.get(...args)??null},async all(){return {results:statement.all(...args)}},async run(){return {meta:statement.run(...args)}}}},async batch(statements){sql.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
const bucket=new Map();const r2={async put(key,body){bucket.set(key,String(body))},async get(key){return bucket.has(key)?{json:async()=>JSON.parse(bucket.get(key)),text:async()=>bucket.get(key)}:null},async delete(key){bucket.delete(key)}};
const fetchBefore=globalThis.fetch;globalThis.fetch=async (url,options)=>new Response(JSON.stringify({id:options.headers.authorization.slice(7)}),{status:200});
const env={CHALLENGE_DB:db,USER_DATA_BUCKET:r2,SUPABASE_URL:'https://auth.test',SUPABASE_ANON_KEY:'test'};
async function callPath(uid,parts,body,query=''){
 const request=new Request('https://app.test/api/challenge/leaderboard/'+parts.join('/')+query,{method:body===undefined?'GET':'POST',headers:{...(uid?{authorization:'Bearer '+uid}:{}),'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const r=await onRequest({request,env,params:{path:parts}});return {status:r.status,...await r.json()};
}
const call=(uid,action,body,query='')=>callPath(uid,['duels',...(action?[action]:[])],body,query);
const migration=readFileSync(new URL('../cloudflare/challenge-online-p5.sql',import.meta.url),'utf8');sql.exec(migration);sql.exec(migration);
const insert=sql.prepare(`INSERT INTO challenge_online_duels(id,sender_id,recipient_id,sender_name,recipient_name,target,objective_key,benchmark_match_id,benchmark_score,benchmark_accuracy,benchmark_streak,benchmark_darts,created_at,status,completed_at,outcome) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
for(const [id,status] of [['one','pending'],['two','completed'],['three','declined'],['four','cancelled']])insert.run(id,'alice','bob','Alice','Bob',impactKey('classic'),'key-'+id,'m-'+id,40,90,3,40,'2026-12-01T00:00:00.000Z',status,status==='pending'?null:'2026-12-02T00:00:00.000Z',status==='completed'?'recipient':null);
insert.run('private','eve','mallory','Eve','Mallory',impactKey('classic'),'private-key','private-match',40,90,3,40,'2026-12-01T00:00:00.000Z','pending',null,null);
const inbox=async uid=>callPath(uid,['duels','notifications']);
const read=async(uid,events,expectedUserId=uid)=>callPath(uid,['duels','notifications','read'],{expectedUserId,events});
assert.equal((await inbox('alice')).unread,2);assert.equal((await inbox('bob')).unread,5);assert.equal((await inbox('eve')).unread,0);assert.equal((await inbox('mallory')).unread,1);
assert.equal((await read('bob',[{duel_id:'one',event_kind:'invitation'}],'alice')).status,400);
assert.equal((await read('bob',[{duel_id:'private',event_kind:'invitation'}])).status,200);assert.equal(sql.prepare("SELECT COUNT(*) n FROM challenge_online_notification_reads WHERE duel_id='private'").get().n,0);
assert.equal((await read('bob',[{duel_id:'one',event_kind:'invitation'}])).status,200);assert.equal((await read('bob',[{duel_id:'one',event_kind:'invitation'}])).status,200);assert.equal((await inbox('bob')).unread,4);assert.equal((await inbox('alice')).unread,2);
assert.equal((await read('bob',[{duel_id:'two',event_kind:'fake'}])).status,400);assert.equal((await callPath('eve',['duels','detail'],undefined,'?id=one')).status,404);assert.equal((await callPath('bob',['duels','detail'],undefined,'?id=one')).duel.id,'one');
assert.equal((await call('bob','',undefined,'?filter=received')).duels.length,4);assert.equal((await call('bob','',undefined,'?filter=sent')).duels.length,0);assert.equal((await call('alice','',undefined,'?filter=closed')).duels.length,3);assert.equal((await call('eve','',undefined,'?filter=closed')).duels.length,0);
assert.equal((await call('bob','decline',{duelId:'one'})).status,200);assert.equal((await inbox('alice')).unread,3);
const pending=(await inbox('bob')).events;assert.equal((await read('bob',pending.map(({duel_id,event_kind})=>({duel_id,event_kind})))).status,200);assert.equal((await inbox('bob')).unread,0);assert.equal((await inbox('alice')).unread,3);
console.log('P5: migration idempotente, notifications, accès, lecture synchronisée, filtres et détail ciblé OK');globalThis.fetch=fetchBefore;
