import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
const ts=createRequire(import.meta.url)('typescript');
const compile=p=>{const r=ts.transpileModule(readFileSync(new URL('../'+p,import.meta.url),'utf8'),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);return r.outputText;};
const install={};runInNewContext(compile('src/lib/musicConnectInstall.ts'),{exports:install,URL,Date});
const react={useState:()=>[null,()=>{}],useEffect:()=>{},createElement:(type,props,...children)=>({type,props:{...props,children}})};
const Download=()=>null;
const official='https://multisports-scoring.pages.dev/';
const dev='https://dartscounterv7-ywyz--5173--9d3f0376.local-corp.webcontainer.io/';
const pilot='/music-connect/mss-music-connect-pc.zip';
const store='https://chromewebstore.google.com/detail/mss/'+ 'a'.repeat(32);
function render(ua,url=official,music={available:false,enabled:false,busy:false},published=false,platform=""){
 const ex={};runInNewContext(compile('src/components/settings/NativeMusicConnectPanel.tsx'),{exports:ex,navigator:{userAgent:ua,platform},window:{location:{href:url}},require:id=>id==='react'?react:id.includes('nativePlatform')?{getRuntimePlatform:()=> 'web'}:id.includes('desktopRuntime')?{readDesktopRuntime:async()=>null}:id.includes('musicConnectInstall')?{...install,musicConnectStoreUrl:b=>published&&b==='chrome'?store:null}:Download});
 const root=ex.default({music,L:fr=>fr,onOpenYouTube:()=>{},nativeYoutubeMode:true,setNativeYoutubeMode:()=>{}});const nodes=[];function walk(n,hidden=false){if(Array.isArray(n)){n.forEach(v=>walk(v,hidden));return;}if(!n||typeof n!=='object')return;nodes.push({...n,hidden});walk(n.props?.children,hidden||n.type==='details');}walk(root);return nodes;
}
for(const ua of ['Windows Chrome/140','Windows Edg/140','Windows Firefox/140']){const nodes=render(ua);const a=nodes.find(n=>n.props.href===pilot);assert.ok(a&&!a.hidden);assert.equal(a.props.onClick,undefined);assert.ok(nodes.some(n=>n.type===Download&&!n.hidden));assert.equal(nodes.find(n=>n.props.role==='switch').props.disabled,true);}
assert.ok(render('Windows Firefox/140',dev).some(n=>n.props.href===dev&&!n.hidden));assert.ok(render('Windows Chrome/140',dev,undefined,true).some(n=>n.props.href===dev&&!n.hidden));assert.ok(!render('Android Chrome/140').some(n=>n.props.href===pilot||n.type===Download));assert.ok(!render('iPhone').some(n=>n.props.href===pilot||n.type===Download));
const approved=render('Windows Chrome/140',official,undefined,true);assert.ok(approved.some(n=>n.props.href===store));assert.ok(!approved.some(n=>n.props.href===pilot));
let switched=false;const connected=render('Windows Chrome/140',official,{available:true,enabled:false,platform:'browser',permission:true,busy:false,enable:v=>{switched=v;}});connected.find(n=>n.props.role==='switch').props.onClick();assert.equal(switched,true);assert.ok(!connected.some(n=>n.props.href===pilot));
console.log('V66 installation access: visible pilot/Windows, DEV link, approved store, mobile isolation, explicit ON: OK (simulated).');

const emulated=render('Mozilla Android Mobile Chrome/140',official,undefined,false,'Win32');
assert.ok(emulated.some(n=>n.props.href===pilot&&!n.hidden));
assert.ok(emulated.some(n=>n.type===Download&&!n.hidden));
assert.equal(install.musicConnectBrowser('Mozilla Android Mobile Chrome/140','Win32'),'chrome');
assert.equal(install.musicConnectBrowser('Mozilla Android Mobile Chrome/140','Linux armv8l'),null);
console.log('V91: Windows host with mobile UA retains PC installation access; real Android remains isolated.');
