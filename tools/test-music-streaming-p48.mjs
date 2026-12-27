import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
for(const kind of ['chromium','firefox']){
 const code=readFileSync(`desktop/music-connect/${kind}/background.js`,'utf8');
 const chrome={runtime:{onMessage:{addListener(){}}}};
 for(const host of ['open.spotify.com','play.qobuz.com','listen.tidal.com','music.apple.com','soundcloud.com','www.soundcloud.com']){
  const bar={querySelector:s=>({textContent:/artist|lightLink|sub-copy/i.test(s)?'Artist':'Track'})};
  const document={querySelector:()=>bar,querySelectorAll:()=>[]};
  const ctx={chrome,URL,location:{protocol:'https:',hostname:host},navigator:{mediaSession:{playbackState:'playing'}},document};
  const track=runInNewContext(code+`\nreadUniversalMedia(${JSON.stringify(host)})`,{...ctx});
  assert.equal(track.title,'Track');assert.equal(track.artist,'Artist');assert.equal(track.playing,true);
  ctx.navigator.mediaSession.metadata={title:'Native title',artist:'Native artist'};
  assert.equal(runInNewContext(code+`\nreadUniversalMedia(${JSON.stringify(host)})`,{...ctx}).title,'Native title');
  assert.equal(runInNewContext(code+'\nreadUniversalMedia("evil.test")',{...ctx}),null);
 }
 assert.equal(JSON.parse(readFileSync(`desktop/music-connect/${kind}/manifest.json`)).version,'0.3.5');
}
console.log('P48: 62 assertions passed (simulated DOM).');
