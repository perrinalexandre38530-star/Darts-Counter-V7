const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { gzipSync, gunzipSync } = require('node:zlib');
const read = p => fs.readFileSync(p, 'utf8');
const compile = (s,p) => {const result=ts.transpileModule(s,{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});assert.deepEqual(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error),[]);return result.outputText;};
const source = read('src/lib/storageVault.ts');
const extract = source.slice(source.indexOf('export async function prepareNasArchiveJson('),source.indexOf('export async function restoreNasMemorySlot('));
const exporter = source.slice(source.indexOf('type NativeJsonExportResult ='),source.length);
let rawCall, oldCall, paths=[], active=true, decoded=0, clicked=0, blob, revoked, timerMs;
const anchor={click(){clicked++},remove(){}};
const context = {exports:{}, Blob, Response, URLSearchParams, DecompressionStream,
  apiGetBytes:async (path,opts)=>{paths.push(path);assert.equal(opts.manual,true);assert.equal(opts.timeoutMs,180000);opts.assertRequestCurrent();opts.onDownloadProgress?.(10,20);return rawCall(path,opts)},
  apiGet:async (path,opts)=>{paths.push(path);opts.assertRequestCurrent();return oldCall(path,opts)},
  strFromU8:bytes=>Buffer.from(bytes).toString('utf8'),gunzipSync,
  decodeMaybeCompressedNasPayloadAsync:async value=>value._format==='gzip+store-v2'?JSON.parse(gunzipSync(Buffer.from(value.data,'base64')).toString('utf8')):value,
  Capacitor:{isNativePlatform:()=>false,getPlatform:()=> 'web'},
  URL:{createObjectURL:b=>{blob=b;return 'blob:test'},revokeObjectURL:u=>{revoked=u}},
  document:{createElement:()=>anchor,body:{appendChild(){}}},window:{setTimeout:(fn,ms)=>{timerMs=ms;fn()}},
};
vm.runInNewContext(compile(extract+'\n'+exporter,'storageVault-export.ts'),context);
const {prepareNasArchiveJson,exportJsonTextDownload}=context.exports;
const guard=()=>{if(!active)throw new Error('account changed')};
const options={assertCurrent:guard,onProgress:(l,t)=>assert.equal(l,10),onDecode:()=>decoded++};
const snapshot={_v:2,idb:{history:Array.from({length:157},(_,i)=>({id:`game-${i}`,owner:['old-a','old-b','new'][i%3],payloadCompressed:i<108?'bad-original':'valid',stats:{darts:i}}))},localStorage:{label:'é 🎯'}, media:'x'.repeat(61*1024*1024)};
const original=JSON.stringify(snapshot,null,1);
const bytes=gzipSync(original);
const httpError=status=>Object.assign(new Error(`HTTP ${status}`),{status});
(async()=>{
  rawCall=async()=>({snapshotId:'a/1',bytes});oldCall=async()=>{throw new Error('unexpected fallback')};
  const text=await prepareNasArchiveJson('a/1',options);
  assert.equal(text,original);assert.equal(JSON.parse(text).idb.history.length,157);assert.equal(decoded,1);assert.deepEqual(paths,['/sync/slots/a%2F1/raw']);
  // User's second click: the anchor is triggered before the promise resolves.
  const downloading=exportJsonTextDownload(text,'MSS-NAS-a/1.json');assert.equal(clicked,1);const done=await downloading;
  assert.equal(done.fileName,'MSS-NAS-a_1.json');assert.equal(await blob.text(),original);assert.equal(timerMs,60000);assert.equal(revoked,'blob:test');blob=null;
  console.log('PASS 157 entries, 108 original unreadable details retained verbatim, Unicode, 61 MiB payload, exact raw JSON, browser click synchronous.');
  const small={_v:2,history:[{id:'m1'}]};const smallJson=JSON.stringify(small);
  for(const status of [404,409,502]){
    paths=[];rawCall=async()=>{throw httpError(status)};oldCall=async()=>({id:'arch',payload:{_format:'gzip+store-v2',compressed:true,data:gzipSync(smallJson).toString('base64')}});
    assert.equal(await prepareNasArchiveJson('arch',{...options,trash:true}),smallJson);assert.deepEqual(paths,['/sync/slots/arch/raw?trash=1','/sync/slots/arch?transport=1&trash=1']);
  }
  paths=[];rawCall=async()=>({snapshotId:'arch',bytes:Buffer.from('<html>proxy</html>')});oldCall=async()=>({id:'arch',payload:small});assert.equal(await prepareNasArchiveJson('arch',options),smallJson);assert.equal(paths.length,2);
  rawCall=async()=>({snapshotId:'latest',bytes:gzipSync(smallJson)});paths=[];assert.equal(await prepareNasArchiveJson('latest',options),smallJson);assert.deepEqual(paths,['/sync/pull/raw']);
  rawCall=async()=>({snapshotId:'other',bytes:gzipSync(smallJson)});await assert.rejects(prepareNasArchiveJson('arch',options),/autre archive/);
  rawCall=async()=>{throw httpError(401)};paths=[];await assert.rejects(prepareNasArchiveJson('arch',options),/401/);assert.equal(paths.length,1);
  rawCall=async()=>{active=false;return {snapshotId:'arch',bytes:gzipSync(smallJson)}};await assert.rejects(prepareNasArchiveJson('arch',options),/account changed/);active=true;
  rawCall=async()=>({snapshotId:'arch',bytes:gzipSync('broken JSON')});await assert.rejects(prepareNasArchiveJson('arch',options));
  rawCall=async()=>({snapshotId:'arch',bytes:gzipSync(smallJson).subarray(0,12)});await assert.rejects(prepareNasArchiveJson('arch',options));
  context.DecompressionStream=undefined;rawCall=async()=>({snapshotId:'arch',bytes:gzipSync(smallJson)});assert.equal(await prepareNasArchiveJson('arch',options),smallJson);
  const page=read('src/pages/StorageVaultPage.tsx');compile(page,'StorageVaultPage.tsx');compile(source,'storageVault.ts');assert.match(page,/entry.source === "nas" \? prepareNasExport\(entry\)/);assert.match(page,/entry.source === "nas" \? prepareNasExport\(entry, true\)/);assert.match(page,/const token = await ensureNasTokenFromOnlineRuntime\(currentAuthForVault\);\s*assertCurrent\(\)/);assert.match(page,/onClick=\{\(\) => void downloadPreparedNasExport\(\)\}/);assert.match(page,/Le compte a changé pendant l’export/);assert.doesNotMatch(extract,/apiPost|apiDelete|importCloudSnapshot|localStorage|historyV4/);
  console.log('PASS legacy fallback, trash flag, latest, wrong archive, 401, account switch, corrupt JSON/gzip, no DecompressionStream, syntax and GET-only export. Transport/browser mocked; live NAS not tested.');
})().catch(err=>{console.error(err);process.exitCode=1;});
