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
 const a=device(),b=device(),other=device('B'),k='babyfoot_state_v3',p='dc-petanque-active-v1';
 a.storage.setItem(k,'{"score":1}');await a.sync.all();await b.sync.all();assert.equal(b.get(k).score,1);
 let pre=writes;await a.sync.all();await b.sync.all();assert.equal(writes,pre);
 a.put(p,{score:2});b.put('dc_modecfg_baseball',{rounds:9});await a.sync.all();await b.sync.all();await a.sync.all();assert.equal(b.get(p).score,2);assert.equal(a.get('dc_modecfg_baseball').rounds,9);
 a.put(k,{score:3});await a.sync.sync(k);b.playing(true);await b.sync.sync(k);assert.equal(b.get(k).score,1);b.playing(false);await b.sync.sync(k);assert.equal(b.get(k).score,3);
 a.put(k,{score:4});b.put(k,{score:5});await a.sync.sync(k);await b.sync.sync(k);assert.equal(b.states.get(k),'conflict');assert.equal(b.get(k).score,5);b.choose(k,'remote');await b.sync.sync(k);assert.equal(b.get(k).score,4);
 const backup=a.slots.exportGameSlotBackup();a.put(k,{score:6});for(const [key,value] of Object.entries(backup))a.slots.restoreGameSlotBackup(key,value);assert.equal(a.get(k).score,6);await a.sync.sync(k);await b.sync.sync(k);
 a.slots.removeGameSlot(k);await a.sync.sync(k);await b.sync.sync(k);assert.equal(b.get(k),null);assert.equal(a.get(k),null);await other.sync.all();assert.equal(other.get(p),null);assert.equal(other.slots.restoreGameSlotBackup(Object.keys(backup)[0],Object.values(backup)[0]),false);
 const c=device('C');c.put(k,{score:9});c.failRead();pre=writes;await c.sync.sync(k);assert.equal(writes,pre);assert.equal(c.get(k).score,9);
 const d=device('D');d.put(k,{score:8});d.failWrite();await d.sync.sync(k);assert.equal(d.get(k).score,8);
 const e=device();e.storage.setItem(p,'{"score":99}');await e.sync.all();assert.equal(e.get(p).score,99);assert.equal(e.states.get(p),'conflict');
 assert.equal(a.slots.isGameSlotKey('sb-secret-auth-token'),false);assert.equal(a.slots.isGameSlotKey('dc_modecfg_baseball'),true);
 const catalog=a.load('../games/dartsWave61').DARTS_WAVE_61;
 for(const m of catalog){const row={id:'w-'+m.id,kind:m.id,status:'in_progress',updatedAt:100,resume:{mode:'wave61',route:'wave61_play',modeId:m.id,config:{},state:{mode:'wave61',modeId:m.id,players:[{id:'p'}],visits:[],activePlayerIndex:0}}};assert.ok(a.policy.liveRecord(row),m.id);assert.equal(a.policy.liveRecord({...row,status:'finished'}),null);assert.equal(a.policy.liveRecord({...row,resume:{...row.resume,state:{...row.resume.state,activePlayerIndex:2}}}),null);}
 assert.equal(a.policy.liveRecord({id:'c',kind:'cricket',status:'in_progress',updatedAt:100,resume:{config:{},state:{}}}),null);
 console.log(`P9: slots, legacy adoption, union, no-op, active guard, conflict choice, backup protection, tombstone, isolation, failures, ${catalog.length} Wave61 synthetic checkpoint formats: OK`);
})().catch(e=>{console.error(e);process.exitCode=1;});
