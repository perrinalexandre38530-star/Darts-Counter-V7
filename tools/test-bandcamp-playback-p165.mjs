import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {createHash,webcrypto} from 'node:crypto';
const require=createRequire(import.meta.url),ts=require('typescript');
const cache=new Map(),audios=[];
class FakeAudio {
  currentTime=0;volume=1;error=null;src='';paused=true;
  constructor(){audios.push(this);}
  play(){this.paused=false;this.onplaying?.();return Promise.resolve();}
  pause(){this.paused=true;this.onpause?.();}
  removeAttribute(k){if(k==='src')this.src='';}
  load(){}
}
const files=['bandcampPilot','bandcampPlayback','musicPlaybackFocus','bandcampSession'];
const sessionStorage={getItem:()=>null,setItem(){},removeItem(){}};
function load(name){if(cache.has(name))return cache.get(name);assert.ok(files.includes(name),name);const exports={};cache.set(name,exports);const code=ts.transpileModule(readFileSync(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert.equal(code.diagnostics.length,0);runInNewContext(code.outputText,{exports,require:id=>load(id.replace(/^\.\//,'')),Audio:FakeAudio,URL,URLSearchParams,crypto:webcrypto,TextEncoder,Uint8Array,DataView,ArrayBuffer,AbortController,DOMException,window:{sessionStorage},setTimeout,clearTimeout,fetch:async()=>Response.json({'subsonic-response':{status:'ok',artists:{index:[]},playlists:{playlist:[{id:'p',name:'P'}]},playlist:{entry:[{id:'t',title:'Song',artist:'Artist'}]}}})});return exports;}
const p=load('bandcampPlayback'),f=load('musicPlaybackFocus'),s=load('bandcampSession');
const c={username:'test',password:'secret-not-in-url'},tracks=[{id:'1',title:'One',artist:'A',album:'A',coverArt:'cover'},{id:'2',title:'Two',artist:'B',album:'B'}];
let ambientStops=0;f.registerMssAmbientStop(()=>ambientStops++);
p.startBandcampPlayback(tracks,0,c);assert.equal(p.getBandcampPlayback().status,'playing');assert.equal(ambientStops,1);assert.equal(f.isExternalMusicFocused(),true);
const a=audios.at(-1),url=new URL(a.src);assert.equal(url.origin,'https://bandcamp.com');assert.equal(url.pathname,'/api/subsonic/rest/stream.view');assert.equal(url.searchParams.get('id'),'1');assert.equal(url.searchParams.get('p'),null);assert.ok(!a.src.includes(c.password));assert.equal(url.searchParams.get('t'),createHash('md5').update(c.password+url.searchParams.get('s')).digest('hex'));assert.equal(new URL(p.getBandcampPlayback().art).searchParams.get('id'),'cover');
p.setBandcampVolume(.3);assert.equal(a.volume,.3);p.toggleBandcampPlayback();assert.equal(a.paused,true);p.setBandcampInterrupted(true);p.setBandcampInterrupted(false);assert.equal(a.paused,true);p.toggleBandcampPlayback();assert.equal(a.paused,false);p.setBandcampInterrupted(true);assert.equal(a.paused,true);p.setBandcampInterrupted(false);assert.equal(a.paused,false);
const late=a.onended;a.onended();assert.equal(p.getBandcampPlayback().track.title,'Two');assert.equal(a.src,'');late();assert.equal(p.getBandcampPlayback().track.title,'Two');const b=audios.at(-1);b.onerror();assert.equal(p.getBandcampPlayback().status,'error');p.toggleBandcampPlayback();assert.equal(p.getBandcampPlayback().status,'playing');p.previousBandcampTrack();assert.equal(p.getBandcampPlayback().track.title,'One');p.nextBandcampTrack();p.nextBandcampTrack();assert.equal(p.getBandcampPlayback().track,null);assert.equal(f.isExternalMusicFocused(),false);
s.syncBandcampOwner({ready:true,status:'signed_in',userId:'a'});s.editBandcampDraft('username','user');s.editBandcampDraft('password','pw');await s.connectBandcampSession();s.setBandcampView('playlists');await s.openBandcampPlaylist('p');s.playBandcampSelection(0);assert.equal(p.getBandcampPlayback().track.title,'Song');s.syncBandcampOwner({ready:true,status:'signed_in',userId:'b'});assert.equal(p.getBandcampPlayback().track,null);assert.equal(audios.at(-1).src,'');assert.equal(s.getBandcampSession().accountName,'');assert.equal(f.isExternalMusicFocused(),false);
console.log('P16.5 playback: official URL, auth, artwork, play/pause, focus, interruption, volume, queue, stale events, error/retry, account change OK (simulated audio)');
