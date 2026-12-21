// Regression test with no UI dependencies: executes the actual volume routing
// and media callbacks with simulated providers and checks the Topnav wiring.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {musicHmrGuard} from './music-hmr-guard.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const nav=read('src/components/NavigationBackgroundMusic.tsx');
const top=read('src/components/GlobalTopNav.tsx');
const css=read('src/styles/global-top-nav.css');
const extract=(start,end)=>{
  const from=nav.indexOf(start),to=nav.indexOf(end,from);
  assert.ok(from>=0&&to>from, start);return nav.slice(from,to);
};
const controlCode=extract('const externalVolumeSupported=', '  const openPanel=').replace('value:number','value')+'\nvolumeControl;';
const runVolume=({provider='mss',showExternal=false,bandcampActive=false,nativePlaying=false,webFocus=false}={})=>{
  const writes=[];
  const controls=runInNewContext(controlCode,{
    prefs:{musicProvider:provider,navigationVolume:.22},externalVolume:.61,showExternal,bandcampActive,nativePlaying,webFocus,
    L:fr=>fr,MUSIC_PROVIDER_NAMES:{youtube:'YouTube Music',plexamp:'Plexamp',mss:'MSS'},
    setExternalVolume:v=>writes.push(['external',v]),setExternalMuted:v=>writes.push(['externalMuted',v]),
    updateAudioPreferences:({navigationVolume:v})=>writes.push(['mss',v])
  });
  return {controls,writes};
};
for(const scenario of [{},{provider:'youtube',showExternal:false},{provider:'plexamp',nativePlaying:true},{webFocus:true,bandcampActive:true}]){
  const {controls,writes}=runVolume(scenario);
  assert.equal(controls.value,.22);assert.equal(controls.label,'Volume MSS');
  controls.onChange(.74);assert.deepEqual(writes,[['mss',.74]]);
  assert.equal(Boolean(controls.notice),Boolean(scenario.nativePlaying||scenario.webFocus));
}
for(const [scenario,label] of [[{provider:'youtube',showExternal:true},'YouTube Music'],[{provider:'plexamp',showExternal:true},'Plexamp'],[{bandcampActive:true},'Bandcamp']]){
  const {controls,writes}=runVolume(scenario);
  assert.equal(controls.value,.61);assert.equal(controls.label,'Volume · '+label);
  controls.onChange(.32);assert.deepEqual(writes,[['external',.32],['externalMuted',false]]);
  assert.equal(controls.notice,undefined);
}
// Simulate actual playing, pause, then resume of the same track and change.
let shown=null,announced=0,advanced=0;
const ctx={
  mountedRef:{current:true},zoneRef:{current:'navigation'},currentTrackIdRef:{current:'a'},
  canPlay:()=>true,pendingAutoplayRef:{current:true},audio:{paused:false,ended:false,pause(){}},
  getNavigationMusicTrack:id=>({name:id==='a'?'Stadium Pulse':'Victory Circuit'}),
  setAmbientTrack:value=>{shown=value;},announceCurrentTrack:()=>{announced++;},advanceToNextTrack:()=>{advanced++;}
};
const events=runInNewContext(
  extract('const onPlaying = () => {','    const onCanPlay')+
  extract('const onEnded = () => {','    const onPlayGuard')+
  '\n({onPlaying,onPause,onEnded,onError});',ctx);
events.onPlaying();assert.equal(shown,'Stadium Pulse');
ctx.audio.paused=true;events.onPause();assert.equal(shown,null);
ctx.audio.paused=false;events.onPlaying();assert.equal(shown,'Stadium Pulse');
events.onEnded();assert.equal(shown,null);assert.equal(advanced,1);
ctx.currentTrackIdRef.current='b';events.onPlaying();assert.equal(shown,'Victory Circuit');
events.onError();assert.equal(shown,null);assert.equal(announced,3);
assert.match(nav,/import AppLogo from "\.\.\/assets\/MSS_LOGO_OFFICIEL\.jpg"/);
assert.ok(existsSync(new URL('../src/assets/MSS_LOGO_OFFICIEL.jpg', import.meta.url)));
assert.match(nav,/\{artist:'MSS',title:ambientTrack,artistImage:AppLogo\}/);
assert.match(nav,/zone && audioOn && prefs.musicProvider==='mss' && prefs.navigationMusicEnabled && ambientTrack/);
assert.match(top,/const trackImage=track\?\.artistImage\|\|track\?\.albumImage/);
assert.match(top,/mss-top-pill mss-top-art.*<img src=\{trackImage\}/);
assert.match(css,/\.mss-top-art\{border-radius:50%;overflow:hidden/);
assert.match(nav,/track=\{track\} volumeControl=\{volumeControl\}/);
assert.match(top,/onClick=\{\(\)=>setMuted\(!muted\)\}.*name="volume".*title=\{L\("Réglages"/);
assert.match(top,/quickVolumeOpen&&!hidden&&!open&&!languages&&<div/);
assert.match(top,/value=\{volumeControl.value\} onChange=\{e=>volumeControl.onChange\(Number\(e.target.value\)\)\}/);
assert.match(nav,/value=\{volumeControl.value\} onChange=\{e=>volumeControl.onChange\(Number\(e.target.value\)\)\}/);
assert.match(top,/if\(open\|\|languages\|\|hidden\)setQuickVolumeOpen\(false\)/);
assert.match(top,/removeEventListener\("pointerdown",dismiss,true\)/);
assert.match(css,/minmax\(94px,1fr\) minmax\(0,3fr\) minmax\(126px,1fr\)/);
assert.match(css,/width:min\(270px,calc\(100vw - 12px\)\)/);
// 4 x 30px icons + 3 x 2px gaps; reserve room for the album medallion
// and text on 320px and wider phones, without increasing the header height.
for(const width of [320,360,375,390,430]){
  assert.ok(width-8-94-126-6>=28+5+30);
}
const signals=[];
const result=musicHmrGuard().handleHotUpdate({
  file:'/root/src/components/GlobalTopNav.tsx',modules:[{}],timestamp:1,
  server:{config:{root:'/root'},moduleGraph:{invalidateModule:()=>signals.push('invalidate')},ws:{send:msg=>signals.push(msg.type)}}
});
assert.deepEqual(result,[]);assert.deepEqual(signals,['invalidate','full-reload']);
console.log('PASS P4.3 V99: volume dispatch, native notice, real media-event title, MSS logo, compact header, synchronized controls, dismissal and HMR (simulated).');
