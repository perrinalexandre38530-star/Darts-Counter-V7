import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {subsonicMD5,connectBandcampPilot,bandcampPlaylistTracks,parseSubsonicResponse} from '../src/lib/bandcampPilot.ts';
for(const value of ['', 'a','abc','message digest','éè🎸'.repeat(60),'x'.repeat(1000)])assert.equal(subsonicMD5(value),createHash('md5').update(value).digest('hex'));
const creds={username:'test-listener',password:'test-password-only'},signals=[];let mode='ok';const calls=[];
const data=(content)=>Response.json({'subsonic-response':{status:'ok',...content}});
globalThis.fetch=async (url,init)=>{
  const u=new URL(url,'https://mss.example');assert.equal(u.pathname,'/api/music/bandcamp');assert.equal(u.search,'');assert.equal(init.method,'POST');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');assert.equal(init.referrerPolicy,'no-referrer');
  const request=JSON.parse(init.body);const b=new URLSearchParams(request);assert.equal(init.headers['content-type'],'application/json');assert.equal(b.get('u'),creds.username);assert.equal(b.get('p'),null);assert.equal(b.get('t'),createHash('md5').update(creds.password+b.get('s')).digest('hex'));assert.match(b.get('s'),/^[a-f0-9]{32}$/);assert.ok(!b.toString().includes(creds.password));signals.push(b.get('s'));calls.push(request.method);
  if(mode==='network')throw new TypeError('sensitive raw network detail');
  if(mode==='denied')return Response.json({'subsonic-response':{status:'failed',error:{code:40,message:'secret details'}}});
  if(request.method==='ping')return data({});
  if(request.method==='getPlaylists')return mode==='missing'?data({}):data({playlists:{playlist:[{id:'p1',name:'Rock',songCount:1}]}});
  if(request.method==='getPlaylist'){assert.equal(b.get('id'),'p1');return data({playlist:{entry:[{id:'t1',title:'Song',artist:'Artist',album:'Album',duration:123}]}});}
  throw Error('unexpected endpoint');
};
const signal=new AbortController().signal;
assert.deepEqual(await connectBandcampPilot(creds,signal),[{id:'p1',name:'Rock',trackCount:1}]);
assert.deepEqual(await bandcampPlaylistTracks(creds,'p1',signal),[{id:'t1',title:'Song',artist:'Artist',album:'Album',duration:123}]);
assert.equal(new Set(signals).size,signals.length);assert.equal(calls.length,3);
mode='missing';await assert.rejects(connectBandcampPilot(creds,signal),/Connexion acceptée/);
mode='denied';await assert.rejects(connectBandcampPilot(creds,signal),e=>/refusés/.test(e.message)&&!e.message.includes('secret'));
mode='network';await assert.rejects(connectBandcampPilot(creds,signal),e=>/Relais Bandcamp MSS inaccessible/.test(e.message)&&!e.message.includes('sensitive'));
const aborted=new AbortController();aborted.abort();await assert.rejects(connectBandcampPilot(creds,aborted.signal),{name:'AbortError'});
assert.throws(()=>parseSubsonicResponse('<!DOCTYPE x><subsonic-response status="ok"/>'),/refusée/);
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');const ui=read('src/components/settings/BandcampPilot.tsx');assert.match(read('src/lib/bandcampSession.ts'),/credentials=null/);assert.match(ui,/type="password"/);assert.doesNotMatch(ui,/localStorage|sessionStorage|indexedDB/);assert.match(read('src/components/settings/AudioSettingsPanel.tsx'),/providerTab==='bandcamp-pilot'&&<BandcampPilot\/>/);assert.doesNotMatch(read('src/lib/externalMusic.ts'),/bandcamp/);
console.log('P16 Bandcamp: MD5 vectors, same-origin relay, POST-only auth, fresh salt, playlists/tracks, errors, cancellation, no persistent credentials, isolated UI OK');
