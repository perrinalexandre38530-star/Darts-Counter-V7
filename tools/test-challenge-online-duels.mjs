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
const target=impactKey('doubles');const targetOther=impactKey('classic');
const rules=onlineReplayRules(target);assert.ok(rules);assert.equal(rules.min,true);
const baseKey=`challenge:v3:${target}:arcade:1:none:0:none:0`;
const addScore=sql.prepare(`INSERT INTO challenge_best_scores(objective_key,scope_key,user_id,display_name,target,rule,visits,score,darts,best_streak,accuracy,best_match_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
const entries=[];const imp=impactRules('doubles');
for(let r=0;r<imp.block/3;r++)for(const n of imp.precision)for(let i=0;i<3;i++)entries.push({zone:n?'T':'DBULL',segment:n||null});
for(const n of imp.doubles)for(let i=0;i<imp.threshold;i++)entries.push({zone:'D',segment:n});
for(const n of imp.finishes)entries.push(...fishCheckoutRoute(n,3));
function impactJournal(length){const journal=[...entries];journal.splice(imp.block*imp.precision.length,0,...Array.from({length:length-entries.length},()=>({zone:'MISS',segment:null})));return journal;}
for(const [uid,name,score] of [['alice','Alice',30],['bob','Bob',26]]){const result=await callPath(uid,['impact-submit'],{target,entries:impactJournal(score),expectedUserId:uid,matchId:uid+'-best',displayName:name});assert.equal(result.status,200,JSON.stringify(result));assert.equal(result.bestScore,score);}
addScore.run(baseKey,'official:hidden','eve','Eve',target,'arcade',1,20,20,8,90,'hidden');
addScore.run(baseKey,'public','legacy','Legacy',target,'arcade',1,20,20,8,90,'unverified');
assert.equal((await call(null,'',undefined)).status,401);
assert.equal((await call('legacy','',{target,recipientId:'bob'})).code,'duel_verified_record_required');
assert.equal((await call('alice','',{target,recipientId:'alice'})).status,400);
assert.equal((await call('alice','',{target,recipientId:'eve'})).status,400);
assert.equal((await call('alice','',{target:targetOther,recipientId:'bob'})).status,400);
const created=await call('alice','',{target,recipientId:'bob'});assert.equal(created.status,200,JSON.stringify(created));assert.ok(created.id);
assert.equal((await call('alice','',{target,recipientId:'bob'})).id,created.id);
const bobList=await call('bob','',undefined);assert.equal(bobList.duels.length,1);assert.equal(bobList.duels[0].benchmark_score,30);
assert.equal((await call('eve','',undefined)).duels.length,0);
// Sender subsequently improves the record; invitation retains the old value.
const improved=await callPath('alice',['impact-submit'],{target,entries:impactJournal(20),expectedUserId:'alice',matchId:'alice-better',displayName:'Alice'});assert.equal(improved.status,200,JSON.stringify(improved));assert.equal(improved.bestScore,20);
assert.equal((await call('alice','',undefined)).duels[0].benchmark_score,30);
const answer={duelId:created.id,target,matchId:'bob-new-match',expectedUserId:'bob',entries,score:999999};
assert.equal((await call('eve','finish',answer)).status,404);
assert.equal((await call('alice','finish',{...answer,expectedUserId:'alice'})).status,403);
assert.equal((await call('bob','finish',{...answer,target:targetOther})).status,400);
assert.equal((await call('bob','finish',{...answer,entries:entries.slice(0,-1)})).status,400);
const finished=await call('bob','finish',answer);assert.equal(finished.status,200,JSON.stringify(finished));assert.equal(finished.duel.response_score,entries.length);assert.equal(finished.duel.outcome,'recipient');
assert.equal((await call('bob','finish',answer)).status,200);assert.equal((await call('bob','finish',{...answer,matchId:'another'})).status,409);
const next=await call('alice','',{target,recipientId:'bob'});assert.notEqual(next.id,created.id);assert.equal((await call('bob','finish',{...answer,duelId:next.id})).code,'duel_match_used');assert.equal((await call('alice','decline',{duelId:next.id})).status,403);assert.equal((await call('bob','decline',{duelId:next.id})).status,200);assert.equal((await call('bob','finish',{...answer,duelId:next.id})).status,409);
const third=await call('alice','',{target,recipientId:'bob'});assert.equal((await call('bob','cancel',{duelId:third.id})).status,403);assert.equal((await call('alice','cancel',{duelId:third.id})).status,200);
// Public custom rules may appear with no result, but never leak private records or creator IDs.
const publish=await callPath('bob',['publish-rules'],{target:targetOther});assert.equal(publish.status,200,JSON.stringify(publish));assert.equal((await callPath('alice',['publish-rules'],{target:targetOther})).existing,true);
assert.equal((await callPath('bob',['publish-rules'],{target:'fake'})).status,400);
const catalogue=await callPath('bob',['catalog'],undefined,'?mode=arcade:triple-impact');assert.equal(catalogue.status,200,JSON.stringify(catalogue));const published=catalogue.configurations.find(c=>c.target===targetOther);assert.equal(published.participants,0);assert.equal(published.min_score,null);assert.equal(published.shared,1);assert.equal('created_by' in published,false);const scored=catalogue.configurations.find(c=>c.target===target);assert.equal(scored.participants,3);assert.equal(scored.attempts,4);
assert.equal((await callPath('bob',['publish-rules'],{target})).status,200);const merged=await callPath('bob',['catalog'],undefined,'?mode=arcade:triple-impact');assert.equal(merged.configurations.filter(c=>c.target===target).length,1);assert.equal(merged.configurations.find(c=>c.target===target).participants,3);assert.equal(merged.configurations.find(c=>c.target===target).shared,1);
// Exact reproducibility across all independent Arcade engines and special variants.
const targets=CHALLENGE_ARCADE_CATALOG.filter(c=>arcadeOnlineEligible(c.id)).map(c=>arcadeOnlineKey({catalogChallengeId:c.id,catalogLine:14,catalogRounds:7,catalogVariant:'triples',catalogStep:4,catalogMin:40,catalogMax:85,catalogLives:5,catalogTarget:75,catalogSeed:6}));
targets.push(...['doubles','classic','triples'].map(impactKey),chainOnlineTarget({chainVariant:'hybrid',chainFormat:'rounds',chainDarts:3},'T20'),fishConfigKey({fishDarts:9,fishMinutes:0,fishAttempts:1}));
for(const key of targets){const r=onlineReplayRules(key);assert.ok(r,key);assert.deepEqual(onlineReplayRules(onlineReplayCode(key)),r);const config=replayGameConfig(key,'bob','test');assert.equal(config.onlineReplayTarget,key);assert.equal(config.playerIds.length,1);assert.equal(config.visits,r.visits);assert.equal(config.rule,r.rule);assert.equal(config.catalogChallengeId,r.config.catalogChallengeId)}
assert.equal(onlineReplayRules('MSS1:arcade-v1-territory-war--20-classic-5-100-3-60-80-3-1'),null);assert.equal(onlineReplayRules('https://example.com'),null);
const chainKey=targets.at(-2);const chain=onlineReplaySubmission(chainKey,{target:chainKey,entries:[{zone:'T',segment:20},{zone:'T',segment:20},{zone:'D',segment:20}]});assert.equal(chain.score,2);assert.equal(chain.target,chainKey);
const fishKey=targets.at(-1);const fish=onlineReplaySubmission(fishKey,{target:fishKey,entries:fishCheckoutRoute(170,3),elapsed:0,stopped:false});assert.equal(fish.score,170);assert.equal(fish.darts,3);
const stats=(score,accuracy=100,bestStreak=3,darts=3)=>({score,accuracy,bestStreak,darts});assert.ok(compareOnlineBenchmark(target,stats(20),stats(30))<0);assert.ok(compareOnlineBenchmark(chainKey,stats(5),stats(3))<0);assert.equal(compareOnlineBenchmark(fishKey,stats(170),stats(170)),0);
// P6: exact custom rule travels through public catalogue, server replay, and duel.
const customTarget=impactKey('classic','17_12_32_1_3');
const customJournal=[{zone:'T',segment:17},{zone:'MISS',segment:null},{zone:'MISS',segment:null},{zone:'D',segment:12},{zone:'D',segment:16}];
for(const uid of ['alice','bob']){const result=await callPath(uid,['impact-submit'],{target:customTarget,entries:customJournal,expectedUserId:uid,matchId:uid+'-custom'});assert.equal(result.status,200,JSON.stringify(result));assert.equal(result.bestScore,5);}
const badCustom=await callPath('alice',['impact-submit'],{target:impactKey('classic','18_12_32_1_3'),entries:customJournal,expectedUserId:'alice',matchId:'wrong-rule'});assert.equal(badCustom.status,400);
const customDuel=await call('alice','',{target:customTarget,recipientId:'bob'});assert.equal(customDuel.status,200,JSON.stringify(customDuel));
const customAnswer=await call('bob','finish',{duelId:customDuel.id,target:customTarget,matchId:'bob-custom-answer',expectedUserId:'bob',entries:customJournal});assert.equal(customAnswer.status,200,JSON.stringify(customAnswer));assert.equal(customAnswer.duel.response_score,5);
const customCatalog=await callPath('bob',['catalog'],undefined,'?mode=arcade:triple-impact');assert.equal(customCatalog.configurations.find(c=>c.target===customTarget).participants,2);
assert.equal(customCatalog.configurations.find(c=>c.target===target).participants,3);
console.log(`P3: ${targets.length} clés de règlement testées, partage, journal serveur, publication publique sans score, API D1 via SQLite/R2 simulé, invitation figée, droits, refus, annulation, idempotence et départages OK.`);globalThis.fetch=fetchBefore;
