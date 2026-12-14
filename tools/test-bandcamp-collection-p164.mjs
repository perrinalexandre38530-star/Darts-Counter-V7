import assert from 'node:assert/strict';
import {handleBandcampRelay} from '../shared/bandcampRelay.mjs';
import {listBandcampArtists,bandcampArtistAlbums,bandcampAlbumTracks,listBandcampPlaylists} from '../src/lib/bandcampPilot.ts';
const origin='https://mss.example';
const credentials={username:'test-user',password:'test-password'};
const signal=new AbortController().signal;
let mode='ok';const calls=[];
globalThis.fetch=(path,options)=>handleBandcampRelay(new Request(origin+path,options),async(url,init)=>{
  const method=new URL(url).pathname.split('/').pop();calls.push(method);
  assert.equal(new URL(url).origin,'https://bandcamp.com');assert.equal(init.body.get('p'),null);
  assert.equal(init.redirect,'manual');assert.equal(init.body.get('u'),credentials.username);
  let content={};
  if(method==='getArtists.view')content=mode==='missing'?{}:mode==='empty'?{artists:{index:[]}}:{artists:{index:[{name:'A',artist:[{id:'a',name:'Artist',albumCount:1},{id:'a',name:'Artist',albumCount:1}]}]}};
  if(method==='getArtist.view'){assert.equal(init.body.get('id'),'a');content={artist:{name:'Artist',album:{id:'b',name:'Album',songCount:1}}};}
  if(method==='getAlbum.view'){assert.equal(init.body.get('id'),'b');content={album:{name:'Album',artist:'Artist',song:{id:'t',title:'Track',duration:100}}};}
  if(method==='getPlaylists.view')content={playlists:{}};
  return Response.json({'subsonic-response':{status:'ok',...content}});
});
assert.deepEqual(await listBandcampArtists(credentials,signal),[{id:'a',name:'Artist',albumCount:1}]);
assert.deepEqual(await bandcampArtistAlbums(credentials,'a',signal),[{id:'b',name:'Album',artist:'Artist',trackCount:1}]);
assert.deepEqual(await bandcampAlbumTracks(credentials,'b',signal),[{id:'t',title:'Track',artist:'Artist',album:'Album',duration:100}]);
assert.deepEqual(await listBandcampPlaylists(credentials,signal),[]);
mode='missing';await assert.rejects(listBandcampArtists(credentials,signal),/ne renvoie pas la collection/);
mode='empty';assert.deepEqual(await listBandcampArtists(credentials,signal),[]);
const base={u:'x',t:'a'.repeat(32),s:'b'.repeat(32)};
for(const bad of [{method:'getArtist'},{method:'getAlbum',id:''},{method:'getArtists',id:'x'},{method:'stream',id:'t'},{method:'getAlbum',id:'x'.repeat(513)}]){
  const response=await handleBandcampRelay(new Request(origin+'/api/music/bandcamp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...base,...bad})}),()=>{throw Error('must not fetch')});assert.equal(response.status,400);
}
console.log('P16.4: artists, albums, songs, empty playlists, missing vs empty collection, relay allowlist OK');
