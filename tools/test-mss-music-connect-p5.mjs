import assert from 'node:assert/strict';
import {plexLibrary,plexTracks,plexTrackBlob} from '../src/lib/plexMusic.ts';
const base='https://nas.plex.direct:32400';
const source={id:'nas',name:'NAS',base,token:'scoped-server-token'};
const requests=[];
globalThis.fetch=async (input,init)=>{
  const u=new URL(input),token=init.headers['X-Plex-Token'];requests.push({u,token});
  const ok=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
  if(u.pathname==='/api/v2/user')return new Response('',{status:403});
  if(u.pathname==='/api/v2/resources')return ok([
    {provides:'server',clientIdentifier:'nas',name:'NAS',accessToken:source.token,connections:[{uri:base,local:true},{uri:'https://evil.example'}]},
    {provides:'server',clientIdentifier:'missing',name:'No token',connections:[{uri:'https://missing.plex.direct'}]},
    {provides:'server',clientIdentifier:'empty',name:'Empty',accessToken:'empty-token',connections:[{uri:'https://empty.plex.direct'}]},
  ]);
  if(u.hostname==='empty.plex.direct'){assert.equal(token,'empty-token');return ok({MediaContainer:{size:0}});}
  assert.equal(u.origin,base);assert.equal(token,source.token);
  if(u.pathname==='/playlists'){
    if(u.searchParams.has('playlistType'))return ok({MediaContainer:{size:0}});
    const offset=u.searchParams.get('X-Plex-Container-Start');assert.equal(offset,init.headers['X-Plex-Container-Start']);
    return ok({MediaContainer:{totalSize:3,Metadata:offset==='0'?[{key:'/playlists/12/items',title:'Smart rock',playlistType:'audio',smart:'1',leafCount:3},{ratingKey:13,title:'Films',playlistType:'video'}]:[{ratingKey:14,title:'Pop',playlistType:'audio',leafCount:1}]}});
  }
  if(u.pathname==='/playlists/12/items'){
    const offset=Number(u.searchParams.get('X-Plex-Container-Start'));
    const count=offset===0?100:2;
    return ok({MediaContainer:{Metadata:Array.from({length:count},(_,i)=>({type:'track',playlistItemID:offset+i+1,title:'Track '+(offset+i),Media:[{Part:[{key:`/library/parts/${offset+i+1}/2/file.mp3`}]}]}))}});
  }
  throw Error('Unexpected request '+u);
};
const library=await plexLibrary('managed-account-token');
assert.equal(library.playlists.length,2);assert.equal(library.playlists[0].smart,true);assert.equal(library.playlists[0].trackCount,3);assert.equal(library.playlists[0].serverId,'nas');
assert.deepEqual(library.servers.map(s=>s.status),['ready','unavailable','empty']);assert.ok(!JSON.stringify(library.servers).includes('scoped-server-token')&&!JSON.stringify(library.servers).includes('managed-account-token')&&!JSON.stringify(library.servers).includes('empty-token'));
assert.ok(!requests.some(r=>r.u.hostname==='evil.example'||r.u.hostname==='missing.plex.direct'));
assert.ok(requests.filter(r=>r.u.hostname.endsWith('.plex.direct')).every(r=>r.token!=='managed-account-token'));
const signal=new AbortController().signal;
assert.equal((await plexTracks(source,'12',signal)).length,102);
await assert.rejects(plexTrackBlob({...source,base:'https://evil.example'},{name:'x',key:'/library/parts/1/2/file.mp3'},signal),/invalide/);
globalThis.fetch=async()=>new Response(JSON.stringify({MediaContainer:{totalSize:200,Metadata:[{type:'track',ratingKey:1,title:'repeat'}]}}));
await assert.rejects(plexTracks(source,'12',signal),/répétée/);
console.log('MSS Music Connect P5 OK — managed accounts, server-scoped tokens, fallback, audio filter, server summaries, smart playlists, track pagination, repeated page and unsafe origin rejection');
