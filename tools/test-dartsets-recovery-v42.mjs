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
let uid='account-a'; let serial=0; let rejectCodecWrite=false;
const codec={safeLocalStorageGetJson:(k,d)=>{try{return JSON.parse(ls.getItem(k))??d}catch{return d}},safeLocalStorageSetJson:(k,v)=>{if(rejectCodecWrite && k==='dc_dart_sets_v1')return false;ls.setItem(k,JSON.stringify(v));return true},unpackJsonFromStorage:(s,d)=>{try{return JSON.parse(s)}catch{return d}}};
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

const ds=load('src/lib/dartSetsStore.ts');
const a={id:'dartset_123456_a1',name:'Alpha',kind:'plain',profileId:'p1',scope:'private',mainImageUrl:'',createdAt:123456,updatedAt:123456};
const b={...a,id:'dartset_123457_b1',name:'Beta',profileId:'p2'};
const c={...a,id:'dartset_123458_c1',name:'Gamma',kind:undefined,mainMediaKey:'dartset_main:dartset_123458_c1'};
ls.setItem('dc_dart_sets_v1','[]');ls.setItem('dc-dartsets-v1',JSON.stringify([a,b]));
assert.equal(ds.replaceAllDartSets([]),false);assert.equal(JSON.parse(ls.getItem('dc-dartsets-v1')).length,2);
assert.equal(ds.recoverDartSetsFromPersistedStore({items:[a,b,c]}),true);
assert.deepEqual([...ds.getAllDartSets().map(x=>x.id)].sort(),[a.id,b.id,c.id].sort());
assert.equal(ds.getDartSetsForProfile('p1').some(x=>x.id===b.id),false);
assert.equal(JSON.parse(ls.getItem('dc-dartsets-v1')).length,2);
assert.equal(ds.deleteDartSet(a.id),true);ds.mergeDartSetsFromAccountSync([a,b,c]);assert.equal(ds.getAllDartSets().some(x=>x.id===a.id),false);
assert.equal(ds.deleteDartSet(b.id),true);assert.equal(ds.deleteDartSet(c.id),true);assert.equal(ds.recoverDartSetsFromPersistedStore([a,b,c]),false);
ls.removeItem('dc_dart_sets_v1_meta');ls.setItem('dc_dart_sets_v1','[]');window.dispatchEvent(new Event('dc-dartsets-updated'));
rejectCodecWrite=true;
const photo={...a,id:'dartset_123459_d1',name:'Photo',kind:'photo',mainImageUrl:'data:image/png;base64,abc'};
assert.equal(ds.recoverDartSetsFromPersistedStore([photo]),true);assert.equal(ds.getAllDartSets().length,1);assert.equal(ds.getAllDartSets()[0].id,photo.id);assert.equal(JSON.parse(ls.getItem('dc-dartsets-v1')).length,2);
rejectCodecWrite=false;
console.log('OK: empty write guard, legacy preservation, map wrapper, media-only row, owner filtering, tombstones, metadata fallback');
mocks['./storage']={getStorageUser:()=>uid,getStorageUserAliases:()=>[uid],recoverMissingLocalDartSets:async()=>0};
mocks['./dartSetsStore']=ds;mocks['./backup/canonicalBackupArtifact']={isCanonicalBackupArtifact:()=>false,validateCanonicalBackupArtifact:async()=>({ok:true})};
mocks['./supabaseClient']={supabase:{}};
const recovery=load('src/lib/dartSetsRecovery.ts');
const snapshot={portableAccountData:{userId:uid,dartSets:[]},idb:{'store:account-a':{dartSets:[a]},'store:account-b':{dartSets:[{...b,id:'wrong-account'}]}},localStorage:{'dc-dartsets-v1':JSON.stringify([b])},history:{dartSets:[{...a,id:'history-not-library'}]}};
assert.deepEqual([...recovery.extractBackupDartSets(snapshot,[uid]).map(x=>x.id)].sort(),[a.id,b.id].sort());
assert.throws(()=>recovery.extractBackupDartSets({...snapshot,portableAccountData:{userId:'account-b'}},[uid]),/autre compte/);
assert.equal(recovery.extractBackupDartSets({portableAccountData:{dartSets:[{...a,ownerUserId:'account-b'}]}},[uid]).length,0);
console.log('OK: backup explicit partitions, legacy fallback despite empty portable array, foreign scopes rejected, history ignored');
for(const file of ['src/lib/storage.ts','src/lib/accountOwnedSync.ts','src/lib/dartSetsRecovery.ts','src/components/DartSetsPanel.tsx','src/App.tsx']){const result=ts.transpileModule(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),{fileName:file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert.equal(result.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0,file);}
console.log('OK: TS/TSX syntax');
