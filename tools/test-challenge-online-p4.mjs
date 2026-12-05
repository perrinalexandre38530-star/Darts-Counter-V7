import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {onRequest} from '../functions/api/challenge/leaderboard/[[path]].ts';
import {onlinePeriodBounds} from '../src/lib/challengeOnlinePeriods.ts';
import {arcadeOnlineKey} from '../src/lib/challengeArcadeOnline.ts';
import {impactKey,impactRules} from '../src/lib/challengeTripleImpact.ts';
import {fishCheckoutRoute} from '../src/lib/challengeFishTheFish.ts';
const sql=new DatabaseSync(':memory:');
const full=readFileSync(new URL('../cloudflare/challenge-leaderboard-d1.sql',import.meta.url),'utf8');
const migration=readFileSync(new URL('../cloudflare/challenge-online-p4.sql',import.meta.url),'utf8');
sql.exec(full.slice(0,full.indexOf('-- P4:')));
const baseKey=(target,rule='arcade',visits=1)=>`challenge:v3:${target}:${rule}:${visits}:none:0:none:0`;
const old=sql.prepare(`INSERT INTO challenge_best_scores(objective_key,scope_key,user_id,display_name,country_code,target,rule,visits,score,darts,best_streak,accuracy,best_match_id,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const target=impactKey('doubles'), key=baseKey(target);
old.run(key,'public','alice','Ancien Alice','FR',target,'arcade',1,16,16,16,100,'old-record','2025-01-01T00:00:00.000Z');
old.run(key,'public','legacy','Ancien score','FR',target,'arcade',1,17,17,17,100,'legacy-record','2025-01-01T00:00:00.000Z');
sql.exec(migration);sql.exec(migration);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM challenge_online_attempts').get().n,0,'no fabricated historical dates');
assert.equal(sql.prepare('SELECT COUNT(*) n FROM challenge_best_scores').get().n,2,'migration preserves lifetime records');
const db={prepare(text){const statement=sql.prepare(text);let args=[];const numbered=/\?\d+/.test(text);return {bind(...values){args=numbered?[Object.fromEntries(values.map((v,i)=>[String(i+1),v??null]))]:values.map(v=>v??null);return this},async first(){return statement.get(...args)??null},async all(){return {results:statement.all(...args)}},async run(){return {meta:statement.run(...args)}}}},async batch(statements){sql.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
const bucket=new Map();const r2={async put(k,b){bucket.set(k,String(b))},async get(k){return bucket.has(k)?{json:async()=>JSON.parse(bucket.get(k)),text:async()=>bucket.get(k)}:null},async delete(k){bucket.delete(k)}};
const originalFetch=globalThis.fetch;globalThis.fetch=async (url,options)=>new Response(JSON.stringify({id:options.headers.authorization.slice(7)}),{status:200});
const env={CHALLENGE_DB:db,USER_DATA_BUCKET:r2,SUPABASE_URL:'https://auth.test',SUPABASE_ANON_KEY:'test'};
async function call(uid,route,body,query={}){const request=new Request('https://app.test/api/challenge/leaderboard/'+route+'?'+new URLSearchParams(query),{method:body===undefined?'GET':'POST',headers:{...(uid?{authorization:'Bearer '+uid}:{}),'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});const r=await onRequest({request,env,params:{path:[route]}});return {status:r.status,...await r.json()};}
const imp=impactRules('doubles'),entries=[];
for(let r=0;r<imp.block/3;r++)for(const n of imp.precision)for(let i=0;i<3;i++)entries.push({zone:n?'T':'DBULL',segment:n||null});
for(const n of imp.doubles)for(let i=0;i<imp.threshold;i++)entries.push({zone:'D',segment:n});
for(const n of imp.finishes)entries.push(...fishCheckoutRoute(n,3));
function impactJournal(length){const journal=[...entries];journal.splice(imp.block*imp.precision.length,0,...Array.from({length:length-entries.length},()=>({zone:'MISS',segment:null})));return journal;}
async function impact(uid,score,matchId,countryCode='FR'){return call(uid,'impact-submit',{target,entries:impactJournal(score),expectedUserId:uid,matchId,displayName:uid,countryCode});}
const query={target,rule:'arcade',visits:1};
try{
 assert.equal(onlinePeriodBounds('week',new Date('2026-01-01T12:00Z')).start,'2025-12-29T00:00:00.000Z');
 assert.equal(onlinePeriodBounds('month',new Date('2026-01-01T12:00Z')).start,'2026-01-01T00:00:00.000Z');
 assert.equal(onlinePeriodBounds('year',new Date('2026-12-05T12:00Z')).start,'2026-01-01T00:00:00.000Z');
 assert.equal(onlinePeriodBounds('week',new Date('2026-12-06T12:00Z')).start,'2026-11-30T00:00:00.000Z');
 assert.equal((await impact('alice',30,'a-new')).status,200);
 assert.equal((await impact('alice',35,'a-worse')).status,200);
 assert.equal((await impact('alice',35,'a-worse')).status,200);
 assert.equal((await impact('bob',26,'b-new','GB')).status,200);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM challenge_online_attempts').get().n,3);
 assert.equal(sql.prepare('SELECT score FROM challenge_best_scores WHERE user_id=?').get('alice').score,16,'worse attempt does not replace lifetime record');
 const week=await call('alice','standings',undefined,{...query,period:'week'});assert.equal(week.status,200,JSON.stringify(week));assert.equal(week.period,'week');assert.equal(week.participants,2);assert.equal(week.rows[0].userId,'bob');assert.equal(week.personal.score,30);assert.equal(week.personal.playedCount,2);assert.equal(week.personal.rank,2);assert.equal(week.personal.verified,true);assert.equal(week.personal.detailAvailable,false);
 const fr=await call('alice','standings',undefined,{...query,period:'week',country:'FR'});assert.equal(fr.participants,1);assert.equal(fr.personal.rank,1);assert.deepEqual(fr.countries,['FR','GB']);
 assert.equal((await call('alice','standings',undefined,{...query,period:'bogus'})).status,400);
 assert.equal((await call('alice','standings',undefined,{...query,period:'month'})).status,200);
 assert.equal((await call('alice','standings',undefined,{...query,period:'year'})).status,200);
 // Make one publication fall before all current-period cutoffs and verify it is absent from every calendar filter.
 const now=new Date(),earlier=new Date(Date.UTC(now.getUTCFullYear()-1,0,1)).toISOString();
 sql.prepare('UPDATE challenge_online_attempts SET published_at=? WHERE match_id=?').run(earlier,'a-new');
 for(const period of ['week','month','year']){const res=await call('alice','standings',undefined,{...query,period});assert.equal(res.status,200,JSON.stringify(res));assert.equal(res.personal.score,35);assert.equal(res.personal.playedCount,1);}
 // Old lifetime rows cannot be inferred as recent attempts, even if they were updated during the period.
 sql.prepare('UPDATE challenge_best_scores SET updated_at=? WHERE user_id=?').run(new Date().toISOString(),'legacy');
 assert.equal((await call('legacy','standings',undefined,{...query,period:'week'})).personal,null);
 // Descending/declared historical mode, exact configuration and private scope isolation.
 const classic={target:'20',rule:'all',visits:5};const classicKey=baseKey('20','all',5);
 const legacyInput=(matchId,score)=>({...classic,matchId,score,darts:15,bestStreak:3,accuracy:50,displayName:'Charles',countryCode:'FR',stats:{arcadeEvidenceVersion:1}});
 assert.equal((await call('charles','submit',legacyInput('c-first',10))).status,200);
 assert.equal((await call('charles','submit',legacyInput('c-best',20))).status,200);
 assert.equal((await call('charles','submit',legacyInput('c-best',20))).status,200);
 const desc=await call('charles','standings',undefined,{...classic,period:'year'});assert.equal(desc.status,200,JSON.stringify(desc));assert.equal(desc.personal.score,20);assert.equal(desc.personal.playedCount,2);assert.equal(desc.personal.verified,false);
 old.run(classicKey,'official:hidden','eve','PRIVATE_SECRET','FR','20','all',5,9999,15,3,100,'secret',new Date().toISOString());
 const addAttempt=sql.prepare(`INSERT INTO challenge_online_attempts(objective_key,scope_key,user_id,match_id,target,rule,visits,score,darts,best_streak,accuracy,verified,published_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`);
 addAttempt.run(classicKey,'official:hidden','eve','secret','20','all',5,9999,15,3,100,1,new Date().toISOString());
 assert.equal((await call('charles','standings',undefined,{...classic,period:'year'})).participants,1);
 // Same session multiple objectives must not flood the activity feed.
 const extraKey=baseKey('19','all',5);old.run(extraKey,'public','charles','Charles','FR','19','all',5,18,15,3,50,'c-best',new Date().toISOString());
 addAttempt.run(extraKey,'public','charles','c-best','19','all',5,18,15,3,50,0,new Date().toISOString());
 const activity=await call('alice','activity');assert.equal(activity.status,200,JSON.stringify(activity));assert.equal(activity.events.length,5);assert.equal(activity.events.filter(e=>e.objectives===2).length,1);assert.ok(!JSON.stringify(activity).includes('PRIVATE_SECRET'));assert.ok(!JSON.stringify(activity).includes('match_id'));assert.ok(!JSON.stringify(activity).includes('user_id'));assert.ok(activity.events.some(e=>e.verified===0));
 assert.equal((await call(null,'activity')).status,401);
 // Account changes propagate through the current identity join without touching scores.
 await call('alice','profile',{displayName:'Alice Actualisée',countryCode:'DE',avatarUrl:''});
 const after=await call('alice','standings',undefined,{...query,period:'week',country:'DE'});assert.equal(after.personal.displayName,'Alice Actualisée');assert.equal(after.personal.score,35);
 // New eligible Ghost challenge with a fixed number of visits.
 const ghost=arcadeOnlineKey({catalogChallengeId:'ghost-challenge',catalogRounds:1});
 const ghostRes=await call('alice','arcade-submit',{target:ghost,expectedUserId:'alice',matchId:'ghost-1',displayName:'Alice Actualisée',countryCode:'DE',entries:[{zone:'T',segment:20},{zone:'D',segment:20},{zone:'MISS',segment:null}]});assert.equal(ghostRes.status,200,JSON.stringify(ghostRes));assert.equal(ghostRes.bestScore,100);
 // More than one page: rank and participant count remain correct.
 for(let i=0;i<12;i++){const user=`other${i}`,match=`other-match-${i}`;old.run(classicKey,'public',user,user,'FR','20','all',5,100+i,15,3,50,match,new Date().toISOString());addAttempt.run(classicKey,'public',user,match,'20','all',5,100+i,15,3,50,0,new Date().toISOString());}
 const page1=await call('charles','standings',undefined,{...classic,period:'week',page:0});assert.equal(page1.rows.length,8);assert.equal(page1.hasMore,true);assert.equal(page1.participants,13);assert.equal(page1.personal.rank,13);
 const page2=await call('charles','standings',undefined,{...classic,period:'week',page:1});assert.equal(page2.rows[0].rank,9);assert.equal(page2.rows.length,5);assert.equal(page2.hasMore,false);
 const activity2=await call('alice','activity',undefined,{page:1});assert.equal(activity2.events.length,6);assert.ok(activity2.hasMore);
 console.log('P4 API: idempotent migration, actual per-period attempts, UTC boundaries, min/max, deduplication, verification labels, geography, personal rank, pagination, public-only grouped activity, Ghost scoring OK');
}finally{globalThis.fetch=originalFetch;sql.close()}
