const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const compile=(file)=>{const res=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});assert.deepEqual(res.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error),[]);return res.outputText;};
const files=['src/lib/dartsMatchDrafts.ts','src/lib/dartsDraftSyncPolicy.ts','src/lib/dartsDraftAccountSync.ts'];
const compiled=Object.fromEntries(files.map(f=>['./'+f.split('/').pop().replace('.ts',''),compile(f)]));
for(const f of ['src/lib/accountOwnedSync.ts','src/pages/FiveLivesPlay.tsx','src/pages/HalveItPlay.tsx','src/pages/FiveLivesConfig.tsx','src/pages/HalveItConfig.tsx','src/components/DartsResumeDraftCard.tsx'])compile(f);
class MemoryStorage{constructor(){this.map=new Map();}getItem(k){return this.map.get(k)??null;}setItem(k,v){this.map.set(k,String(v));}removeItem(k){this.map.delete(k);}}
const server=new Map();let writes=0,reads=0,seq=0;
function device(owner='A'){
 const store=new MemoryStorage(), mods={};let active=true, failRead=false, failWrite=false, duringWrite=null, closed=false;
 class CustomEvent extends Event{constructor(t,opts){super(t);this.detail=opts.detail;}}
 const win=new EventTarget();
 const ctx=vm.createContext({localStorage:store,window:win,CustomEvent,Date,TextEncoder,crypto:webcrypto,console:{warn(){}},require:n=>load(n),Uint8Array});
 function load(n){if(mods[n])return mods[n].exports;const m={exports:{}};mods[n]=m;vm.runInContext('(function(exports,require,module){'+compiled[n]+'\n})',ctx)(m.exports,n=>load(n),m);return m.exports;}
 const drafts=load('./dartsMatchDrafts'),syncLib=load('./dartsDraftAccountSync');
 const serverKey=m=>owner+':'+m;
 const transport={async read(mode){reads++;if(failRead)throw Error('offline');return server.has(serverKey(mode))?structuredClone(server.get(serverKey(mode))):null;},async write(mode,raw,previous){if(failWrite)throw Error('MSS_DRAFT_GLOBAL_QUOTA');const cur=server.get(serverKey(mode));if((cur?.client_updated_at||0)!==(previous?.client_updated_at||0))throw Error('CAS');writes++;const row={owner_user_id:owner,document_type:'darts_resume_p8',document_id:mode,payload:{value:raw},client_updated_at:++seq,updated_at:String(seq),deleted_at:null};server.set(serverKey(mode),row);if(duringWrite){const f=duringWrite;duringWrite=null;f();}return structuredClone(row);},async closed(){return closed;}};
 const sync=syncLib.createDartsDraftAccountSync(owner,transport,()=>active);
 return {store,drafts,syncLib,sync,put:(m,id,score)=>drafts.writeDartsMatchDraft(m,{id},{score},owner),get:m=>drafts.readDartsMatchDraft(m,owner),clear:m=>drafts.clearDartsMatchDraft(m,owner),stop:()=>active=false,failRead:()=>failRead=true,failWrite:()=>failWrite=true,duringWrite:f=>duringWrite=f,closed:()=>closed=true,choice:(m,c)=>syncLib.chooseDartsDraftConflict(owner,m,c),status:m=>syncLib.getDartsDraftSyncState(owner,m)};
}
(async()=>{
 const a=device(),b=device(),other=device('B');const m='chase';
 assert.equal(a.put(m,'match1',10),true);assert.equal(await a.sync.sync(m),true);assert.equal(await b.sync.sync(m),true);assert.equal(b.get(m).snapshot.score,10);
 const count=writes;assert.equal(a.put(m,'match1',10),true);assert.equal(await a.sync.sync(m),true);assert.equal(writes,count,'identical re-render no write');
 a.put(m,'match1',20);assert.equal(await a.sync.sync(m),true);assert.equal(await b.sync.sync(m),true);assert.equal(b.get(m).snapshot.score,20);
 // Both devices edited from a common baseline; no blind overwrite.
 a.put(m,'match1',30);b.put(m,'match1',40);await a.sync.sync(m);assert.equal(await b.sync.sync(m),false);assert.equal(b.status(m),'conflict');assert.equal(b.get(m).snapshot.score,40);assert.equal(JSON.parse(server.get('A:'+m).payload.value).snapshot.score,30);
 b.choice(m,'remote');assert.equal(await b.sync.sync(m),true);assert.equal(b.get(m).snapshot.score,30);
 // A live screen may not be changed under the player's feet.
 const end=b.drafts.beginDartsDraftSession(m,'A');a.put(m,'match1',50);await a.sync.sync(m);assert.equal(await b.sync.sync(m),false);assert.equal(b.get(m).snapshot.score,30);end();assert.equal(await b.sync.sync(m),true);assert.equal(b.get(m).snapshot.score,50);
 // Explicit clear propagates; clearing an absent slot is not a deletion.
 b.clear(m);assert.equal(await b.sync.sync(m),true);assert.equal(await a.sync.sync(m),true);assert.equal(a.get(m),null);assert.equal(JSON.parse(server.get('A:'+m).payload.value).matchId,'match1');const n=writes;a.clear(m);await a.sync.sync(m);assert.equal(writes,n);
 // A new game following a confirmed deletion may be started in the same slot.
 a.put(m,'match2',1);await a.sync.sync(m);await b.sync.sync(m);assert.equal(b.get(m).config.id,'match2');
 await other.sync.sync(m);assert.equal(other.get(m),null);
 // An unassigned legacy draft is not uploaded.
 const guest=device('C');guest.drafts.writeDartsMatchDraft('halve_it',{id:'guest'},{score:1});await guest.sync.sync('halve_it');assert.equal(server.has('C:halve_it'),false);
 // Missing local row after a restore gets the remote version back.
 const restored=device();await restored.sync.sync(m);assert.equal(restored.get(m).config.id,'match2');
 const failed=device('D');failed.put('five_lives','d1',1);failed.failRead();const pre=writes;assert.equal(await failed.sync.sync('five_lives'),false);assert.equal(writes,pre);assert.equal(failed.get('five_lives').snapshot.score,1);
 const quota=device('E');quota.put('five_lives','e1',1);quota.failWrite();assert.equal(await quota.sync.sync('five_lives'),false);assert.equal(quota.get('five_lives').snapshot.score,1);
 const inFlight=device('F');inFlight.put('split_score','f1',1);inFlight.duringWrite(()=>inFlight.put('split_score','f1',2));assert.equal(await inFlight.sync.sync('split_score'),false);assert.equal(inFlight.get('split_score').snapshot.score,2);assert.equal(await inFlight.sync.sync('split_score'),true);assert.equal(JSON.parse(server.get('F:split_score').payload.value).snapshot.score,2);
 const gone=device('G');gone.put('chase','g1',1);gone.stop();const r=reads;assert.equal(await gone.sync.sync('chase'),false);assert.equal(reads,r);
 // Never restore a game already present in the P6 history table.
 const closed=device();closed.closed();assert.equal(await closed.sync.sync(m),true);assert.equal(closed.get(m),null);assert.ok(JSON.parse(server.get('A:'+m).payload.value).deletedAt);
 const source=fs.readFileSync('src/lib/accountOwnedSync.ts','utf8');assert.match(source,/p8\.needsSync/);assert.match(source,/p8\.all\(\)/);assert.match(source,/\.eq\("client_updated_at",previous\.client_updated_at\)\.eq\("updated_at",previous\.updated_at\)/);assert.match(source,/p8\.stop\(\)/);assert.doesNotMatch(source,/historyMatch:\s*"darts_resume_p8"/);
 console.log('P8: cross-device pull/push, no-op, divergence, conflict choice, active gameplay guard, tombstones, new game, account/guest isolation, restore gap, read/quota failures, in-flight edit, P6 closure and wiring passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});
