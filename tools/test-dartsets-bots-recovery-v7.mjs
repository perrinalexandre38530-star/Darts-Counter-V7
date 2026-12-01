import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
class MemoryStorage {
  data = new Map();
  get length() { return this.data.size; }
  key(i) { return [...this.data.keys()][i] ?? null; }
  getItem(k) { return this.data.get(k) ?? null; }
  setItem(k,v) { this.data.set(k,String(v)); }
  removeItem(k) { this.data.delete(k); }
}
const ls = new MemoryStorage();
const window = new EventTarget(); window.localStorage=ls;
let uid='account-a'; let serial=0;
const codec={safeLocalStorageGetJson:(k,d)=>{try{return JSON.parse(ls.getItem(k))??d}catch{return d}},safeLocalStorageSetJson:(k,v)=>{ls.setItem(k,JSON.stringify(v));return true},unpackJsonFromStorage:(s,d)=>{try{return JSON.parse(s)}catch{return d}}};
const asyncNoop=async()=>null;
const mocks={
 './imageStorageCodec':codec,'./dartPresets':{dartPresets:[]},'./serverConfig':{resolveRuntimeMediaUrl:x=>x},
 './userMediaFallback':{captureUserMediaFallback:asyncNoop,readFirstLocalUserMediaFallback:asyncNoop,resolveUserMediaFallback:asyncNoop,dartSetMainMediaKey:x=>`dartset_main:${x}`,dartSetThumbMediaKey:x=>`dartset_thumb:${x}`,botAvatarMediaKey:x=>`bot_avatar:${x}`},
 './directR2BackupApi':{deleteAccountR2Media:asyncNoop,deleteDirectR2MediaFallback:asyncNoop},
 './manualNasSync':{markNasSyncDirty:()=>{},pushNasSyncDirtyReason:()=>{}},'nanoid':{nanoid:()=>`generated-${++serial}`},
 'lz-string':{default:{compressToUTF16:x=>x,decompressFromUTF16:x=>x}},'./avatarSafe':{MAX_AVATAR_DATA_URL_CHARS:500000},
 './botCountries':{normalizeBotCountryCode:x=>x,resolveProBotCountryCode:()=>null},
 './officialBots':{getOfficialBots:()=>[{id:'official-1',name:'Official',systemBot:true}],isOfficialBotId:x=>x==='official-1'},
 './accountScope':{getAccountScopeId:()=>uid,accountScopedLocalStorageKey:(k,u)=>`${u||uid}:${k}`,adoptLegacyLocalStorageKey:()=>false},
 './avatarGallery':{readAvatarGallery:()=>[]}
};
function load(path){const source=fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true},reportDiagnostics:true});assert.equal(compiled.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);const module={exports:{}};vm.runInNewContext(compiled.outputText,{module,exports:module.exports,require:n=>{if(!(n in mocks))throw Error('Missing mock '+n);return mocks[n]},window,localStorage:ls,Event,CustomEvent,Blob,console,setTimeout,clearTimeout,URL,Date,Map,Set});return module.exports;}
const ds=load('src/lib/dartSetsStore.ts');const bots=load('src/lib/bots.ts');
const a={id:'dartset_123456_a1',name:'Alpha',kind:'plain',profileId:'p1',scope:'private',mainImageUrl:'',createdAt:123456,updatedAt:123456};
const b={...a,id:'dartset_123457_b1',name:'Beta',profileId:'p2'};
const cpu={id:'bot_custom_1',name:'CPU custom',level:'pro',avatarSeed:'seed'};
ls.setItem('dc_dart_sets_v1','[]');assert.equal(ds.getAllDartSets().length,0);
assert.equal(ds.recoverDartSetsFromPersistedStore([a,{id:'avatar',name:'fake',type:'profile'}]),true);assert.equal(ds.getAllDartSets().length,1);assert.equal(ds.getAllDartSets()[0].id,a.id);
assert.equal(ds.mergeDartSetsFromAccountSync([a,b]),true);assert.equal(ds.getAllDartSets().length,2);
assert.equal(ds.getDartSetsForProfile('p1').some(x=>x.id===b.id),false);
assert.equal(ds.deleteDartSet(a.id),true);assert.equal(ds.mergeDartSetsFromAccountSync([a,b]),true);assert.equal(ds.getAllDartSets().some(x=>x.id===a.id),false);
assert.equal(ds.deleteDartSet(b.id),true);assert.equal(ds.recoverDartSetsFromPersistedStore([a,b]),false);assert.equal(ds.getAllDartSets().length,0);
assert.equal(ds.mergeDartSetsFromAccountSync([]),false);assert.equal(ds.getAllDartSets().length,0);
assert.equal(bots.recoverBotsFromPersistedStore([cpu]),true);assert.equal(bots.getCustomBotsForPersistence().length,1);
assert.equal(bots.restoreBotsFromSnapshot([],{protectEmpty:true}),false);assert.equal(bots.getCustomBotsForPersistence().length,1);
assert.equal(bots.restoreBotsFromSnapshot([{id:'official-1',name:'Official',systemBot:true}],{protectEmpty:true}),false);
assert.equal(bots.saveBots([]),true);assert.equal(bots.hasExplicitlyEmptyBots(),true);assert.equal(bots.recoverBotsFromPersistedStore([cpu]),false);
uid='account-b';assert.equal(bots.hasExplicitlyEmptyBots(),false);assert.equal(bots.getCustomBotsForPersistence().length,0);assert.equal(bots.recoverBotsFromPersistedStore([cpu]),true);
assert.equal(bots.restoreBotsFromSnapshot([],{protectEmpty:true,explicitEmpty:true}),true);assert.equal(bots.getCustomBotsForPersistence().length,0);assert.equal(bots.hasExplicitlyEmptyBots(),true);
console.log('OK: recovery, private ownership, remote additions, tombstones, empty snapshots, bot namespace and explicit deletion');
for(const file of ['src/lib/storage.ts','src/lib/accountOwnedSync.ts','src/pages/ProfilesBots.tsx']){const result=ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{fileName:file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert.equal(result.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0,file);}
console.log('OK: TS/TSX syntax');
