// Run with node tools/test-topnav-p41-render.mjs (TypeScript dev dependency required).
// Render the actual transpiled component with isolated hooks/services. No network,
// no browser, and no effect execution: catches render-time ReferenceErrors.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const file = new URL('../src/components/NavigationBackgroundMusic.tsx', import.meta.url);
const source = readFileSync(file, 'utf8');
const result = ts.transpileModule(source, {fileName:'NavigationBackgroundMusic.tsx', reportDiagnostics:true, compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}});
assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
function scenario(provider, mode, native=false, bandcamp=false) {
  const url='https://www.youtube.com/playlist?list=TEST';
  const prefs={musicProvider:provider,masterEnabled:true,navigationMusicEnabled:provider==='mss',navigationVolume:.5,externalPlaylists:{youtube:url}};
  const states=[],refs=[]; let cursor=0,refCursor=0;
  const noop=()=>{};
  const React={useState(init){const i=cursor++; if(!(i in states))states[i]=typeof init==='function'?init():init;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];},useRef(init){const i=refCursor++;return refs[i]??(refs[i]={current:init});},useEffect:noop,useLayoutEffect:noop,useReducer:()=>[0,noop],useSyncExternalStore:(_s,get)=>get(),useMemo:f=>f(),useCallback:f=>f,createElement:(type,props,...children)=>({type,props:{...props,children}})};
  const component=()=>null;
  const modules={'../lib/musicAccountMemory':{readMusicAccountHint:()=>null},react:React,'./GlobalTopNav':component,'../hooks/useYoutubeHeaderDock':{useYoutubeHeaderDock:(_route,enabled)=>enabled?{mode}:null},'../hooks/useNativeMusicConnect':{useNativeMusicConnect:()=>({available:native,enabled:native,permission:native,track:native?{title:'Native song',playing:true}:null})},'../lib/bandcampPlayback':{getBandcampPlayback:()=>({track:bandcamp?{title:'Bandcamp song',artist:'Bandcamp artist'}:null,status:'playing'}),subscribeBandcampPlayback:noop},'../lib/bandcampSession':{getBandcampSession:()=>({dockRoute:null,dockSelected:false}),subscribeBandcampSession:noop,setBandcampDockOpen:noop},'../contexts/LangContext':{useLang:()=>({lang:'fr'})},'../i18n/legacyLocalizedText':{pickLegacyLocalizedText:(_lang,fr)=>fr},'../hooks/useAuthOnline':{useAuthOnline:()=>({ready:true,userId:'test'})},'../contexts/AudioContext':{useAudio:()=>({muted:false,setMuted:noop})},'../awena/AwenaProvider':{useAwenaOptional:()=>null},'../contexts/ThemeContext':{useTheme:()=>({theme:{}})},'../lib/awenaAudioFocus':{isAwenaAudioFocusActive:()=>false},'../lib/audioPreferences':{getAudioPreferences:()=>prefs},'../lib/gameplayRoutes':{isGameplayRouteName:()=>false},'../lib/musicAccountPlaylists':{getMusicAccount:()=>({playlists:[{url,name:'Test playlist'}]})},'../lib/externalMusic':{parseMusicPlaylist:(_p,u)=>u?{url:u}:null,MUSIC_PROVIDER_NAMES:{youtube:'YouTube',mss:'MSS'},MUSIC_PROVIDERS:['mss','youtube']}};
  const exports={};
  runInNewContext(result.outputText,{exports,require:id=>modules[id]??component,document:{visibilityState:'visible'}});
  function render(route='gameSelect',allowed=true){cursor=0;refCursor=0;return exports.default({route,musicUiAllowed:allowed,go:noop});}
  const initial=render();assert.equal(initial.type,component);assert.equal(initial.props.open,false);assert.equal(initial.props.compactVideo,false);
  initial.props.onOpen();const opened=render();assert.equal(opened.props.open,true);
  if(provider==='youtube'&&!native&&!bandcamp){assert.equal(opened.props.track.title,'Test playlist');assert.equal(opened.props.youtubeSuspended,false);}
  if(provider==='youtube'&&!native&&!bandcamp){
    const find=(node)=>{if(!node||typeof node!=='object')return null;if(node.props?.onOpenExternally)return node;for(const child of (Array.isArray(node)?node:node.props?.children||[])){const result=find(child);if(result)return result;}return null;};
    const embed=find(opened);assert.ok(embed);assert.equal(embed.props.videoAllowed,true);embed.props.onOpenExternally();
    const handed=render('home');assert.equal(handed.props.open,false);assert.equal(handed.props.compactVideo,false);assert.equal(find(handed).props.videoAllowed,false);
    handed.props.onOpen();assert.equal(render().props.open,true);
  }
  opened.props.onClose();const closed=render('home');assert.equal(closed.props.open,false);
  if(provider==='youtube'&&!native&&!bandcamp){assert.equal(closed.props.compactVideo,mode==='video');assert.equal(closed.props.youtubeSuspended,mode!=='video');assert.equal(closed.props.track.title,'Test playlist');}
  if(bandcamp){assert.equal(closed.props.track.title,'Bandcamp song');assert.equal(closed.props.compactVideo,false);}
  if(native){assert.equal(closed.props.nativeMusicPlaying,true);assert.equal(closed.props.track.title,'Native song');assert.equal(closed.props.compactVideo,false);}
  assert.equal(render('home',false),null);
}
scenario('mss','preview');scenario('youtube','preview');scenario('youtube','video');scenario('youtube','preview',true);scenario('youtube','preview',false,true);
console.log('TOPNAV P4.1 render smoke OK — MSS, YouTube preview/video, native music, open/close, route change and disabled UI (mocked hooks).');
