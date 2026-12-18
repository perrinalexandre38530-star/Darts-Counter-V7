import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
const ts=createRequire(import.meta.url)('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function compile(p){const r=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;}
const ex={};runInNewContext(compile('src/lib/universalMusic.ts'),{exports:ex});
const snap=ex.normalizeUniversalMusicSnapshot;
const track={source:' VLC ',title:' Local MP3 ',artist:' Artist ',album:' Album ',playing:true,position:999,duration:123,albumImage:'data:image/jpeg;base64,AAAA',secret:'should never leave adapter'};
const valid=snap({enabled:true,permission:true,track});assert.equal(valid.track.source,'VLC');assert.equal(valid.track.title,'Local MP3');assert.equal(valid.track.artist,'Artist');assert.equal(valid.track.album,'Album');assert.equal(valid.track.position,123);assert.equal(valid.track.duration,123);assert.equal(valid.track.albumImage,track.albumImage);assert.equal(valid.track.secret,undefined);
for(const gate of [{enabled:false},{permission:false},{unavailable:true},{enabled:'true'}])assert.equal(snap({enabled:true,permission:true,track,...gate}).track,undefined);
assert.equal(snap({enabled:true,permission:true,track:{...track,albumImage:'https://example.test/secret?token=1',position:-1,duration:Infinity}}).track.albumImage,undefined);
assert.equal(snap({enabled:true,permission:true,track:{...track,position:-1,duration:Infinity}}).track.position,undefined);
assert.equal(snap({enabled:true,permission:true,track:{...track,title:'',playing:false}}).track,undefined);
assert.equal(snap({enabled:true,permission:true,track:{...track,source:''}}).track,undefined);
const direct={};runInNewContext(compile('src/lib/externalMusic.ts'),{exports:direct,URL});
for(const p of ['deezer','tidal']){assert.equal(direct.isDirectMusicProviderEnabled(p),false);assert.equal(direct.publicMusicSelection(p),'mss');}
for(const p of ['mss','youtube','plexamp'])assert.equal(direct.publicMusicSelection(p),p);
for(const ready of [true,false]){assert.equal(direct.publicMusicSelection('youtube',ready),'youtube');assert.equal(direct.isDirectMusicProviderEnabled('youtube',ready),true);assert.equal(direct.isDirectMusicProviderEnabled('deezer',ready),false);assert.equal(direct.isDirectMusicProviderEnabled('tidal',ready),false);}
const nav=read('src/components/NavigationBackgroundMusic.tsx'),settings=read('src/components/settings/AudioSettingsPanel.tsx');
for(const source of [nav,settings]){assert.match(source,/disabled=\{!isDirectMusicProviderEnabled\(provider,youtubeReady\)\}/);assert.match(source,/grayscale\(1\)/);assert.doesNotMatch(source,/<DeezerConnectPanel/);}
assert.doesNotMatch(nav,/useDesktopDeezerConnect/);assert.match(nav,/nativeMusic\.available&&nativeMusic\.enabled&&nativeMusic\.permission&&!nativeMusic\.unavailable&&nativeMusic\.track\?\.playing===true/);
const java=read('android/app/src/main/java/com/multisportsscoring/app/MusicConnectPlugin.java');assert.match(java,/getContext\(\)\.getPackageName\(\)\.equals\(c\.getPackageName\(\)\)/);assert.doesNotMatch(java,/source\(c\.getPackageName\(\)\)\.isEmpty/);assert.match(java,/getApplicationLabel/);assert.match(java,/if\(!on\|\|!access\)/);assert.match(java,/STATE_PLAYING\?3/);assert.match(java,/METADATA_KEY_DURATION/);
for(const p of ['src/hooks/useNativeMusicConnect.ts','src/components/settings/NativeMusicConnectPanel.tsx','src/components/NavigationBackgroundMusic.tsx','src/components/settings/AudioSettingsPanel.tsx'])compile(p);
console.log('Universal P1: metadata normalization, consent gates, artwork privacy, provider gating, Android source contract and TS/TSX syntax OK. Native runtime not tested.');
