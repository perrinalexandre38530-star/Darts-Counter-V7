import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function compile(p){const r=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;}
const install={};runInNewContext(compile('src/lib/musicConnectInstall.ts'),{exports:install,URL,Date});
const common={};runInNewContext(compile('src/lib/universalMusic.ts'),{exports:common});
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
// Use real Android hook code, simulated Capacitor API and stable hook slots.
let cursor=0,effects=[],permission=false,enabled=false,opens=0,track=null;
const slots=[],listeners={};
const React={useState(init){const i=cursor++;if(!(i in slots))slots[i]=init;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(init){const i=cursor++;return slots[i]??(slots[i]={current:init});},useCallback(fn){cursor++;return fn;},useEffect(fn){const i=cursor++;if(!(i in slots)){slots[i]=true;effects.push(fn);}}};
const bridge={getSnapshot:async()=>({enabled,permission,track}),setEnabled:async p=>{enabled=p.enabled;},openPermissionSettings:async()=>{opens++;}};
const hook={};runInNewContext(compile('src/hooks/useNativeMusicConnect.ts'),{exports:hook,require:id=>id==='react'?React:id==='@capacitor/core'?{Capacitor:{getPlatform:()=> 'android',isNativePlatform:()=>true,isPluginAvailable:()=>true},registerPlugin:()=>bridge}:common,document:{visibilityState:'visible',addEventListener:(k,v)=>listeners[k]=v,removeEventListener:()=>{}},window:{setTimeout:()=>1,clearTimeout:()=>{},setInterval:()=>1,clearInterval:()=>{},addEventListener:(k,v)=>listeners[k]=v,removeEventListener:()=>{}}});
const render=()=>{cursor=0;const state=hook.useNativeMusicConnect(true);const todo=effects;effects=[];todo.forEach(f=>f());return state;};
render();await flush();let state=render();assert.equal(state.enabled,false);
assert.equal(await state.enable(true),true);await flush();state=render();assert.equal(opens,1);assert.equal(state.enabled,true);assert.equal(state.permission,false);assert.equal(state.track,undefined);
permission=true;track={source:'VLC',artist:'Artist',title:'Song 1',playing:true};listeners.focus();await flush();state=render();assert.equal(state.track.title,'Song 1');
track={...track,title:'Song 2'};listeners.focus();await flush();assert.equal(render().track.title,'Song 2');
assert.equal(await render().enable(false),true);await flush();assert.equal(render().track,undefined);assert.equal(render().enabled,false);
assert.equal(await render().enable(true),true);await flush();assert.equal(opens,1);assert.equal(render().track.title,'Song 2');
permission=false;listeners.focus();await flush();assert.equal(render().track,undefined);
// Render the actual panel with simple element objects; no DOM or native SDK.
const fakeReact={useState:()=>[null,()=>{}],useEffect:()=>{},createElement:(type,props,...children)=>({type,props:{...props,children}})};
function panel(ua,music){const ex={};const Download=()=>null;runInNewContext(compile('src/components/settings/NativeMusicConnectPanel.tsx'),{exports:ex,navigator:{userAgent:ua},require:id=>id==='react'?fakeReact:id.includes('nativePlatform')?{getRuntimePlatform:()=> 'web'}:id.includes('desktopRuntime')?{readDesktopRuntime:async()=>null}:id.includes('musicConnectInstall')?install:Download});const root=ex.default({music,L:fr=>fr,onOpenYouTube:()=>{},nativeYoutubeMode:true,setNativeYoutubeMode:()=>{}});const nodes=[];function walk(n){if(Array.isArray(n)){n.forEach(walk);return;}if(!n||typeof n!=='object')return;nodes.push(n);walk(n.props?.children);}walk(root);return {nodes,Download};}
const mobile=panel('Mozilla Android',{available:false,enabled:false,busy:false});assert.equal(mobile.nodes.filter(n=>n.type===mobile.Download).length,0);assert.equal(mobile.nodes.find(n=>n.props.role==='switch').props.disabled,true);
const desktop=panel('Mozilla Windows',{available:false,enabled:false,busy:false});assert.equal(desktop.nodes.filter(n=>n.type===desktop.Download).length,1);
let toggled=null;const native=panel('Android',{available:true,platform:'android',enabled:false,permission:false,busy:false,enable:v=>{toggled=v;}});const sw=native.nodes.find(n=>n.props.role==='switch');assert.equal(sw.props['aria-checked'],false);sw.props.onClick();assert.equal(toggled,true);
const nav=read('src/components/NavigationBackgroundMusic.tsx');assert.match(nav,/if\(!nativePlaying&&!bandcampActive&&!webFocus&&zone\)void requestPlay\(\)/);const focus=nav.slice(nav.indexOf('const owner=nativeFocusOwner.current'),nav.indexOf('},[nativePlaying,suspendMssMusic])'));assert.doesNotMatch(focus,/suspendNavigationMusicForExternal\(/);assert.match(nav,/webRecognition.visibleSupported\|\|webRecognition.supported/);assert.match(nav,/MUSIC CONNECT P23-V50/);
console.log('P23: ON permission, return, title change, OFF, repeat ON, revoked access, Android/Windows availability UI and temporary ambience focus OK (simulated).');
