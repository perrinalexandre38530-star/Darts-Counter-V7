const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const files=['challengeArcadeCatalog','consolidatedResumePolicy','historyLiveSyncPolicy','historyLiveAccountSync','recoverTop10Morpion','morpionEngine','morpionMatchFormat'];
const compiled=Object.fromEntries(files.map(n=>['./'+n,ts.transpileModule(fs.readFileSync(`src/lib/${n}.ts`,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText]));
compiled['../games/dartsWave61']=ts.transpileModule(fs.readFileSync('src/games/dartsWave61.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const server=new Map(),closed=new Set();let writes=0,seq=0;
function device(owner='A'){
 const mods={},storage=new Map(),local=new Map(),states=new Map();let allowed=true,playing=false,readFail=false,writeFail=false,inFlight=null;
 const ctx=vm.createContext({localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},Date,TextEncoder,crypto:webcrypto,Uint8Array,console:{warn(){}},window:new EventTarget(),CustomEvent:class extends Event{constructor(t,o){super(t);this.detail=o.detail;}}});
 function load(n){if(mods[n])return mods[n].exports;const m={exports:{}};mods[n]=m;vm.runInContext('(function(exports,require,module){'+compiled[n]+'\n})',ctx)(m.exports,load,m);return m.exports;}
 const policy=load('./historyLiveSyncPolicy'),lib=load('./historyLiveAccountSync');
 const key=id=>owner+':'+id;
 const readLocal=id=>({raw:local.get(id)||null,headerTime:local.has(id)?JSON.parse(local.get(id)).updatedAt:null,signature:local.get(id)||null,closed:false});
 const transport={local:async id=>readLocal(id),read:async id=>{if(readFail)throw Error('offline');return server.get(key(id))||null;},closed:async id=>closed.has(key(id)),write:async(id,value,prev)=>{if(writeFail)throw Error('MSS_LIVE_GLOBAL_QUOTA');if((server.get(key(id))?.client_updated_at||0)!==(prev?.client_updated_at||0))throw Error('CAS');const r={payload:{value},client_updated_at:++seq,updated_at:String(seq)};server.set(key(id),r);writes++;if(inFlight){let f=inFlight;inFlight=null;f();}return r;},apply:async(id,value,prev)=>{if(playing||readLocal(id).raw!==prev.raw)return false;local.set(id,value);return true;}};
 const sync=lib.createHistoryLiveSync(owner,transport,()=>allowed,(id,state)=>states.set(id,state));
 const put=(id,t,score,kind='killer')=>{let row={id,matchId:id,kind,status:'in_progress',updatedAt:t,players:[{id:'p',avatar:'data:image/png;base64,abc'}],resume:{config:{id},state:{score}}};local.set(id,policy.stableLiveJSON(policy.liveRecord(row)));};
 return{policy,lib,sync,put,get:id=>local.has(id)?JSON.parse(local.get(id)):null,choose:(id,c)=>lib.chooseHistoryLiveConflict(owner,id,c),state:id=>states.get(id),playing:v=>playing=v,stop:()=>allowed=false,readFail:()=>readFail=true,writeFail:()=>writeFail=true,duringWrite:f=>inFlight=f};
}
(async()=>{
 const a=device(),b=device(),other=device('B');const id='match';
 a.put(id,10,30);assert.equal(await a.sync.sync(id),true);assert.equal(await b.sync.sync(id),true);assert.equal(b.get(id).resume.state.score,30);assert.equal(b.get(id).players[0].avatar,null);
 const count=writes;assert.equal(await a.sync.sync(id),true);assert.equal(writes,count);
 a.put(id,20,40);assert.equal(await a.sync.sync(id),true);assert.equal(await b.sync.sync(id),true);assert.equal(b.get(id).resume.state.score,40);
 a.put(id,30,50);b.put(id,31,60);await a.sync.sync(id);assert.equal(await b.sync.sync(id),false);assert.equal(b.state(id),'conflict');assert.equal(b.get(id).resume.state.score,60);assert.equal(JSON.parse(server.get('A:'+id).payload.value).resume.state.score,50);
 b.choose(id,'remote');assert.equal(await b.sync.sync(id),true);assert.equal(b.get(id).resume.state.score,50);
 a.put(id,40,70);await a.sync.sync(id);b.playing(true);assert.equal(await b.sync.sync(id),false);assert.equal(b.get(id).resume.state.score,50);b.playing(false);assert.equal(await b.sync.sync(id),true);assert.equal(b.get(id).resume.state.score,70);
 // Both branches preserved when choice becomes stale.
 a.put(id,50,80);b.put(id,51,90);await a.sync.sync(id);await b.sync.sync(id);b.choose(id,'local');a.put(id,60,100);await a.sync.sync(id);assert.equal(await b.sync.sync(id),false);assert.equal(b.state(id),'conflict');assert.equal(JSON.parse(server.get('A:'+id).payload.value).resume.state.score,100);b.choose(id,'local');assert.equal(await b.sync.sync(id),true);assert.equal(JSON.parse(server.get('A:'+id).payload.value).resume.state.score,90);
 // Missing and cross-account.
 await other.sync.sync(id);assert.equal(other.get(id),null);const restored=device();assert.equal(await restored.sync.sync(id),true);assert.equal(restored.get(id).resume.state.score,90);
 const c=device('C');c.put('offline',10,1);c.readFail();let pre=writes;assert.equal(await c.sync.sync('offline'),false);assert.equal(writes,pre);
 const d=device('D');d.put('quota',10,1);d.writeFail();assert.equal(await d.sync.sync('quota'),false);assert.equal(d.get('quota').resume.state.score,1);
 const e=device('E');e.put('race',10,1);e.duringWrite(()=>e.put('race',20,2));assert.equal(await e.sync.sync('race'),false);assert.equal(await e.sync.sync('race'),true);assert.equal(JSON.parse(server.get('E:race').payload.value).resume.state.score,2);
 const f=device('F');f.put('closed',10,1);closed.add('F:closed');pre=writes;assert.equal(await f.sync.sync('closed'),false);assert.equal(writes,pre);
 // Restored older snapshot cannot replace the acknowledged baseline.
 const g=device('G');g.put('old',100,3);await g.sync.sync('old');g.put('old',50,1);assert.equal(await g.sync.sync('old'),false);assert.equal(g.state('old'),'conflict');
 // Full X01 journal rather than bounded tail; undo uses newest critical snapshot.
 const p=a.policy, darts=Array.from({length:300},(_,i)=>({v:i}));const x={id:'x',kind:'x01',status:'in_progress',updatedAt:100,resume:{config:{id:'x'},darts:darts.slice(-240),totalDarts:300,livePayload:{config:{id:'x'},darts}}};
 assert.equal(p.liveRecord(x).resume.darts.length,300);assert.equal(p.liveRecord({...x,resume:{...x.resume,livePayload:{}}}),null);
 const critical={matchId:'x',updatedAt:101,config:{id:'x'},darts:darts.slice(0,299)};const snap=p.liveRecord(x,critical);assert.equal(snap.resume.darts.length,299);assert.equal(p.stableLiveJSON(p.liveRecord(snap)),p.stableLiveJSON(snap));assert.equal(p.liveRecord({...x,__mssLiveImportedAt:102},critical).resume.darts.length,300);
 assert.equal(p.liveRecord({...x,status:'finished'}),null);assert.equal(p.liveRecord({...x,kind:'cricket'}),null);
 const source=fs.readFileSync('src/lib/accountOwnedSync.ts','utf8');assert.match(source,/p8b\.sync/);assert.match(source,/liveApplyAllowed/);assert.match(source,/p8b\.stop\(\)/);const sql=fs.readFileSync('supabase/migrations/20261209220000_history_resume_sync_p8b.sql','utf8');assert.match(sql,/MSS_LIVE_ALREADY_CLOSED/);assert.match(sql,/MSS_LIVE_GLOBAL_QUOTA/);assert.match(sql,/after insert or update/i);
 console.log('P8 BIS: convergence, conflict choices, stale choice rejection, active-play guard, restoration, account isolation, quota/read failures, in-flight edit, closure, full X01 journal and undo: OK');
})().catch(e=>{console.error(e);process.exitCode=1;});
