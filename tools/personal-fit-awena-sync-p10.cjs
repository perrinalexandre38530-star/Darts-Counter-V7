const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const {webcrypto}=require('node:crypto');
const sources=['challengeArcadeCatalog','consolidatedResumePolicy','historyLiveSyncPolicy','recoverTop10Morpion','morpionEngine','morpionMatchFormat','gameSlotStorage','gameSlotAccountSync'];
const compile=f=>ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const code=Object.fromEntries(sources.map(n=>['./'+n,compile(`src/lib/${n}.ts`)]));code['../games/dartsWave61']=compile('src/games/dartsWave61.ts');
const server=new Map();let seq=0,writes=0;
function device(owner='A'){
 const mods={},map=new Map(),storage={get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};
 let playing=false,failRead=false,failWrite=false;const states=new Map();
 const scoped=(k,o=owner)=>`mss_account_v1:${o}:${k}`;
 const ctx=vm.createContext({localStorage:storage,window:new EventTarget(),Event,CustomEvent:class extends Event{constructor(t,o){super(t);this.detail=o.detail}},TextEncoder,Uint8Array,crypto:webcrypto,Date,console:{warn(){}}});
 mods['./accountScope']={exports:{getAccountScopeId:()=>owner,accountScopedLocalStorageKey:scoped,adoptLegacyLocalStorageKey(k,o){if(storage.getItem(scoped(k,o))===null&&storage.getItem(k)!==null)storage.setItem(scoped(k,o),storage.getItem(k));}}};
 function load(n){if(n==="lz-string")return {default:require("lz-string")};if(mods[n])return mods[n].exports;assert.ok(code[n],n);let m={exports:{}};mods[n]=m;vm.runInContext('(function(exports,require,module){'+code[n]+'\n})',ctx)(m.exports,load,m);return m.exports;}
 const slots=load('./gameSlotStorage'),api=load('./gameSlotAccountSync'),policy=load('./historyLiveSyncPolicy');
 const transport={index:async()=>[...server].filter(([k])=>k.startsWith(owner+':')).map(([,r])=>({document_id:r.document_id,client_updated_at:r.client_updated_at})),read:async id=>{if(failRead)throw Error('offline');return server.get(owner+':'+id)||null;},write:async(id,payload,old)=>{if(failWrite)throw Error('MSS_GAME_SLOT_ACCOUNT_QUOTA');assert.equal(server.get(owner+':'+id)?.client_updated_at||0,old?.client_updated_at||0);const r={document_id:id,payload,client_updated_at:++seq,updated_at:String(seq)};server.set(owner+':'+id,r);writes++;return r;}};
 const sync=api.createGameSlotSync(owner,transport,()=>true,()=>!playing,(k,v)=>states.set(k,v));
 return{slots,api,policy,sync,storage,states,load,playing:v=>playing=v,failRead:()=>failRead=true,failWrite:()=>failWrite=true,put:(k,v)=>slots.setGameSlot(k,JSON.stringify(v)),get:k=>JSON.parse(slots.getGameSlot(k)||'null'),choose:(k,c)=>api.chooseGameSlotConflict(owner,k,c)};
}
(async()=>{
 const a=device('FIT'), b=device('FIT'), other=device('OTHER');
 const prefs='mss-fit-user-preferences-v1',awena='p10:awena:preferences',rest='p10:fit:rest';
 a.storage.setItem('mss-fit-perf-sessions-v1',JSON.stringify([{id:'s1',startedAt:1,exercises:[]}]));
 b.storage.setItem('mss-fit-perf-sessions-v1',JSON.stringify([{id:'s2',startedAt:2,exercises:[]}]));
 a.storage.setItem('dc_awena_settings_v1',JSON.stringify({enabled:false,voiceName:'device voice',voiceCommandsEnabled:true,volume:.4,preferOnDeviceRecognition:false,rate:1.2}));
 a.storage.setItem('mss-fit-perf-rest-seconds-v1','120');
 a.put(prefs,{goal:'strength',daysPerWeek:3});
 await a.sync.all();await b.sync.all();await a.sync.all();
 const ids=d=>Array.from(d.slots.readFitRecords('session'),r=>r.id).sort().join(',');
 assert.equal(ids(a),'s1,s2');assert.equal(ids(b),'s1,s2');
 assert.deepEqual(b.get(awena),{enabled:false,rate:1.2});assert.equal(b.get(rest).seconds,120);assert.equal(b.get(prefs).goal,'strength');
 a.slots.upsertFitRecord('session',{id:'s3',startedAt:3,exercises:[]});const w=writes;await a.sync.all();assert.equal(writes,w+1);await b.sync.all();assert.equal(ids(b),'s1,s2,s3');
 a.slots.upsertFitRecord('program',{id:'p1',custom:true});b.slots.upsertFitRecord('program',{id:'p2',custom:true});await a.sync.all();await b.sync.all();await a.sync.all();
 assert.equal(a.slots.readFitRecords('program').length,2);assert.equal(b.slots.readFitRecords('program').length,2);
 a.slots.deleteFitRecord('program','p1');await a.sync.all();await b.sync.all();assert.equal(b.slots.readFitRecords('program').length,1);assert.equal(b.slots.readFitRecords('program')[0].id,'p2');
 a.put(prefs,{goal:'fitness'});b.put(prefs,{goal:'mobility'});await a.sync.sync(prefs);await b.sync.sync(prefs);assert.equal(b.states.get(prefs),'conflict');assert.equal(b.get(prefs).goal,'mobility');b.choose(prefs,'remote');await b.sync.sync(prefs);assert.equal(b.get(prefs).goal,'fitness');
 await other.sync.all();assert.equal(ids(other),'');assert.equal(other.get(awena),null);
 for(const k of ['sb-access-token','dc_awena_settings_v1','mss-running-privacy-v1','mss-running-active-sessions-v1','p10:fit:invalid:x'])assert.equal(a.slots.isGameSlotKey(k),false,k);
 assert.equal(JSON.stringify(a.slots.portableAwenaSettings({enabled:true,voiceName:'test',volume:.7,voiceCommandsEnabled:true,rate:{secret:'x'}})), '{"enabled":true}');
 const backup=a.slots.exportGameSlotBackup();assert.ok(Object.keys(backup).some(k=>k.includes('p10%3Afit%3Asession')));assert.ok(Object.keys(backup).every(k=>!other.slots.restoreGameSlotBackup(k,backup[k])));
 a.playing(true);b.put(prefs,{goal:'endurance'});await b.sync.sync(prefs);await a.sync.sync(prefs);assert.equal(a.get(prefs).goal,'fitness');a.playing(false);await a.sync.sync(prefs);assert.equal(a.get(prefs).goal,'endurance');
 const sql=fs.readFileSync('supabase/migrations/20261209230000_personal_fit_awena_sync_p10.sql','utf8');for(const k of [prefs,awena,rest,'mss-running-plan-v1','mss-running-race-goal-v1'])assert.ok(sql.includes(k));assert.ok(sql.includes('4194304')&&sql.includes('33554432')&&sql.includes('MSS_AWENA_DEVICE_SETTING'));
 console.log('P10: legacy FIT union, single-record delta, program deletion, preferences conflict, voice/mic exclusion, backup isolation, route guard, shared quota SQL contract: OK');
})().catch(e=>{console.error(e);process.exitCode=1;});
