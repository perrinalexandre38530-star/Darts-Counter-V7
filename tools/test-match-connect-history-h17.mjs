import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync as read} from 'node:fs';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});
const {sampleXml,sampleWizardRole,sampleWizardFiles,makeAdapterSample,isAdapterSamplePackage}=await import('../src/lib/matchConnect/historyAdapterSample.ts');
const {HISTORY_ADAPTERS,parseInstalledHistoryBundle}=await import('../src/lib/matchConnect/historyAdapters.ts');
const source='org.example.darts',other='org.example.other';
const node=(pkg,text='',children=[],password=false)=>{
 const n={tagName:'node',children,parentElement:null,getAttribute(k){return k==='package'?pkg:k==='text'?text:k==='password'&&password?'true':null;}};
 children.forEach(c=>c.parentElement=n);return n;
};
const flatten=n=>[n,...n.children.flatMap(flatten)];
globalThis.DOMParser=class{
 parseFromString(raw){
  const pkg=raw.includes('other')?other:raw.includes('pilot')?'com.multisportsscoring.app.historypilot':source;
  const root=node(pkg,'',[node(pkg,'Résultat'),node(pkg,'SECRET-PASSWORD',[],true),node(pkg,'',[node(pkg,'SECRET-NESTED')],true),node('com.android.systemui','SECRET-NOTIFICATION',[node(pkg,'SECRET-CROSS')]),node(pkg,'0–1')]);
  return {documentElement:{tagName:'hierarchy'},querySelector:()=>null,querySelectorAll:()=>flatten(root)};
 }
};
assert.equal(sampleWizardRole('01-history.xml'),'history');assert.equal(sampleWizardRole('04-stats-2.XML'),'stats');
assert.throws(()=>sampleWizardRole('partie.xml'),/non reconnu/);
assert(!isAdapterSamplePackage('com.multisportsscoring.app.historypilot'));assert(!isAdapterSamplePackage('com.android.systemui'));assert(isAdapterSamplePackage(source));
const clean=sampleXml('<hierarchy/>','result');assert.deepEqual(clean.groups,[['Résultat','0–1']]);assert.throws(()=>sampleXml('<hierarchy pilot/>','history'),/pas MSS/);
const file=(name,text='<hierarchy/>')=>new File([text],name,{type:'text/xml'});
const batch=await sampleWizardFiles([file('03-stats.xml'),file('02-result.xml'),file('01-history.xml')]);assert.deepEqual(batch.map(x=>x.role),['history','result','stats']);
const sample=makeAdapterSample('Nouvelle application','',batch);assert.equal(sample.package,source);assert.equal(sample.knownAdapter,false);assert.throws(()=>parseInstalledHistoryBundle(sample));assert.equal(HISTORY_ADAPTERS.length,1);
await assert.rejects(sampleWizardFiles([file('01-history.xml'),file('02-result.xml','<hierarchy other/>')]),/Plusieurs applications/);
await assert.rejects(sampleWizardFiles([file('01-history.xml'),file('03-stats.xml')]),/obligatoires/);
await assert.rejects(sampleWizardFiles([file('01-history.xml'),file('02-capture.xml')]),/non reconnu/);
const script=read('tools/capture-history-adapter-h17.ps1','utf8');
assert(script.includes("Read-Host 'Autoriser la capture XML locale"));assert(script.includes('$nodes[0].GetAttribute(\'package\') -cne $Package'));assert(script.includes("DtdProcessing]::Prohibit"));assert(script.includes("GetAttribute('password') -eq 'true'"));assert(script.includes('Remove-Item -LiteralPath $raw'));assert(script.includes('shell rm -f $remote'));assert(!/adb\s+uninstall|pm clear|Invoke-WebRequest/i.test(script));
const installer=read('tools/install-history-pilot-h3.ps1','utf8');
assert(installer.includes('Get-HistoryDevice $adb $Serial'));assert(installer.includes('install -r app/build/outputs/apk/debug/app-debug.apk'));assert(installer.includes('com.multisportsscoring.app.historypilot'));assert(!/\buninstall\b|pm clear/i.test(installer));
const lab=read('src/components/matchConnect/HistoryAdapterSamplePanel.tsx','utf8');assert(lab.includes('sampleWizardFiles(files)'));assert(lab.includes('type="file" multiple'));assert(lab.includes('Aucun résultat importé.'));
console.log('H17 OK — explicit adapter sample batch, package isolation, password/system redaction, unsupported source refusal, ADB scripts/static UI wiring.');
