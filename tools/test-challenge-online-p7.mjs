import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {onRequest} from '../functions/api/challenge/leaderboard/[[path]].ts';
import {legacyOnlineKey,parseLegacyOnlineKey,legacyOnlineSubmission} from '../src/lib/challengeLegacyOnline.ts';
import {onlineReplayRules,onlineReplayCode,replayGameConfig,onlineReplaySubmission} from '../src/lib/challengeOnlineReplay.ts';
import {evaluateChallengeEntries,objectiveForVisit,jdcObjectiveForDart,normalizedDoublesTargets} from '../src/lib/challengeExercises.ts';
const base={target:'20',rule:'all',visits:2};
const configs=[{...base,exerciseType:'classic'}, {...base,exerciseType:'classic',target:'any-double',rule:'double'}, {...base,exerciseType:'classic',target:'any-triple',rule:'triple'}, {...base,exerciseType:'classic',target:'bull',rule:'bull'}, {...base,exerciseType:'clock',visits:21,clockIncludeBull:true,clockScoreMode:'real'}, {...base,exerciseType:'half-it',visits:9,halfItStartScore:60}, {...base,exerciseType:'sequence',visits:4,sequenceObjectives:['20','any-double','bull','any-triple'],sequenceScoreMode:'real'}, {...base,exerciseType:'grouping',groupingMin:15,groupingMax:20,groupingHits:2}, {...base,exerciseType:'jdc',visits:19}, {...base,exerciseType:'doubles8',visits:7,doublesTargets:[20,16],rule:'double'}];
function evidence(c,good=true){return Array.from({length:c.visits*3},(_,i)=>{const obj=objectiveForVisit(c,Math.floor(i/3));if(c.exerciseType==='doubles8'){const n=normalizedDoublesTargets(c);const bonus=i>=n.length*9;return {hit:good?'D':'MISS',segment:good?(bonus?16:Number(obj.split(':')[1])):null,...(bonus?{bonusTarget:16}:{})}}if(!good)return {hit:'MISS'};if(c.exerciseType==='jdc'){const j=jdcObjectiveForDart(i);return j.hit==='bull'?{hit:'50'}:{hit:j.hit==='double'?'D':['S','D','T'][i%3],segment:j.sector};}if(c.exerciseType==='grouping')return {hit:'T',segment:18};if(obj==='any-double')return {hit:'D',segment:19};if(obj==='any-triple')return {hit:'T',segment:17};if(obj==='bull')return {hit:'50'};return {hit:'T'};});}
for(const c of configs){const key=legacyOnlineKey(c);assert.ok(key,c.exerciseType);const r=onlineReplayRules(onlineReplayCode(key));assert.equal(r.target,key);const replay=replayGameConfig(key,'p','duel');assert.equal(replay.exerciseType,c.exerciseType);assert.equal(legacyOnlineKey(replay),key);assert.equal(replay.onlineDuelId,'duel');const entries=evidence(replay);const result=legacyOnlineSubmission({target:key,entries,score:999999});assert.equal(result.score,evaluateChallengeEntries(entries,replay).score);assert.equal(result.darts,entries.length);assert.equal(onlineReplaySubmission(key,{target:key,entries}).score,result.score);assert.throws(()=>legacyOnlineSubmission({target:key,entries:entries.slice(1)}));assert.throws(()=>legacyOnlineSubmission({target:key,entries:[...entries,{hit:'MISS'}]}));assert.equal(parseLegacyOnlineKey(key+'x'),null);}
assert.notEqual(legacyOnlineKey(configs[0]),legacyOnlineKey({...configs[0],visits:3}));assert.notEqual(legacyOnlineKey(configs[4]),legacyOnlineKey({...configs[4],clockScoreMode:'challenge'}));assert.notEqual(legacyOnlineKey(configs[5]),legacyOnlineKey({...configs[5],halfItStartScore:40}));assert.notEqual(legacyOnlineKey(configs[6]),legacyOnlineKey({...configs[6],sequenceObjectives:['any-double','20','bull','any-triple']}));assert.notEqual(legacyOnlineKey(configs[7]),legacyOnlineKey({...configs[7],groupingHits:3}));assert.notEqual(legacyOnlineKey(configs[9]),legacyOnlineKey({...configs[9],doublesTargets:[16,20]}));
const dbl=configs[9],dblKey=legacyOnlineKey(dbl),dblEntries=evidence(dbl);assert.throws(()=>legacyOnlineSubmission({target:dblKey,entries:dblEntries.map((e,i)=>i===19?{...e,bonusTarget:20}:e)}));assert.throws(()=>legacyOnlineSubmission({target:dblKey,entries:dblEntries.map((e,i)=>i===0?{hit:'D'}:e)}));assert.throws(()=>legacyOnlineSubmission({target:legacyOnlineKey(configs[7]),entries:evidence(configs[7]).map((e,i)=>i===0?{hit:'D',segment:2}:e)}));
// Actual API handler with SQLite and mock auth/R2.
const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../cloudflare/challenge-leaderboard-d1.sql',import.meta.url),'utf8'));
const db={prepare(text){const statement=sql.prepare(text);let args=[];const numbered=/\?\d+/.test(text);return {bind(...values){args=numbered?[Object.fromEntries(values.map((v,i)=>[String(i+1),v??null]))]:values.map(v=>v??null);return this},async first(){return statement.get(...args)??null},async all(){return {results:statement.all(...args)}},async run(){return {meta:statement.run(...args)}}}},async batch(statements){sql.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
const bucket=new Map();const r2={async put(key,body){bucket.set(key,String(body))},async get(key){return bucket.has(key)?{json:async()=>JSON.parse(bucket.get(key)),text:async()=>bucket.get(key)}:null},async delete(key){bucket.delete(key)}};
const fetchBefore=globalThis.fetch;globalThis.fetch=async (url,options)=>new Response(JSON.stringify({id:options.headers.authorization.slice(7)}),{status:200});
const env={CHALLENGE_DB:db,USER_DATA_BUCKET:r2,SUPABASE_URL:'https://auth.test',SUPABASE_ANON_KEY:'test'};
async function call(uid,parts,body,query=''){const request=new Request('https://app.test/api/challenge/leaderboard/'+parts.join('/')+query,{method:body===undefined?'GET':'POST',headers:{authorization:'Bearer '+uid,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});const r=await onRequest({request,env,params:{path:parts}});return {status:r.status,...await r.json()};}
try{for(const [i,c] of configs.entries()){
 const key=legacyOnlineKey(c);const good=evidence(c),bad=evidence(c,false);
 const a={target:key,entries:bad,expectedUserId:'alice',matchId:'a'+i,score:99999,displayName:'Alice'};
 const b={target:key,entries:good,expectedUserId:'bob',matchId:'b'+i,displayName:'Bob'};
 assert.equal((await call('alice',['legacy-submit'],{...a,expectedUserId:'bob'})).status,403);
 assert.equal((await call('alice',['submit'],{...a,rule:'arcade',visits:c.visits,stats:{legacyEvidenceVersion:1}})).status,400);
 const publish=await call('alice',['legacy-submit'],a);assert.equal(publish.ok,true,JSON.stringify(publish));assert.equal((await call('alice',['legacy-submit'],a)).ok,true);
 assert.equal((await call('bob',['legacy-submit'],b)).ok,true);
 const cat=await call('alice',['catalog'],undefined,'?mode='+c.exerciseType);assert.ok(cat.configurations.some(x=>x.target===key),JSON.stringify(cat));
 const created=await call('alice',['duels'],{target:key,recipientId:'bob'});assert.equal(created.ok,true,JSON.stringify(created));
 const denied=await call('alice',['duels','finish'],{...b,duelId:created.id,matchId:'answer'+i});assert.equal(denied.status,403);
 const result=await call('bob',['duels','finish'],{...b,duelId:created.id,matchId:'answer'+i});assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.duel.outcome,'recipient');
 const row=sql.prepare('SELECT * FROM challenge_best_scores WHERE target=? AND user_id=?').get(key,'alice');assert.equal(row.score,legacyOnlineSubmission(a).score);assert.equal(row.played_count,1);assert.equal(sql.prepare('SELECT verified FROM challenge_online_attempts WHERE target=? AND user_id=?').get(key,'alice').verified,1);
 const query='?target='+encodeURIComponent(key)+'&rule=arcade&visits='+c.visits+'&period=week';const standings=await call('bob',['standings'],undefined,query);assert.equal(standings.ok,true,JSON.stringify(standings));assert.equal(standings.rows[0].userId,'bob');
 }
 // Free doubles: an equal number of hits must be ordered by sum of sectors,
 // even if the original benchmark holder later sets a better record.
 const c={...base,exerciseType:'classic',target:'any-double',rule:'double',visits:3};const key=legacyOnlineKey(c);
 const throws=n=>Array.from({length:9},(_,i)=>i<3?{hit:'D',segment:n}:{hit:'MISS'});
 const publish=(uid,matchId,n)=>call(uid,['legacy-submit'],{expectedUserId:uid,target:key,matchId,entries:throws(n)});
 assert.equal((await publish('alice','family-a1',10)).ok,true);
 assert.equal((await publish('bob','family-b1',15)).ok,true);
 const created=await call('alice',['duels'],{target:key,recipientId:'bob'});assert.equal(created.ok,true);
 assert.equal((await publish('alice','family-a2',20)).ok,true);
 const detail=await call('bob',['duels','detail'],undefined,'?id='+created.id);assert.equal(detail.duel.benchmark_tie_break_points,30);
 const query='?target='+key+'&rule=arcade&visits=3';
 for(const path of [['standings'],[]]){const rows=await call('bob',path,undefined,query);assert.equal(rows.ok,true,JSON.stringify(rows));assert.equal(rows.rows[0].userId,'alice');assert.equal(rows.rows[0].tieBreakPoints,60);}
 const week=await call('bob',['standings'],undefined,query+'&period=week');assert.equal(week.rows[0].tieBreakPoints,60);
 const result=await call('bob',['duels','finish'],{expectedUserId:'bob',target:key,duelId:created.id,matchId:'family-answer',entries:throws(15)});assert.equal(result.ok,true);assert.equal(result.duel.outcome,'recipient');
 }finally{globalThis.fetch=fetchBefore;sql.close();}
console.log('P7 : sept moteurs historiques, dix règlements, journaux stricts, publication, catalogue, défis, confidentialité, périodes et doublons OK.');
