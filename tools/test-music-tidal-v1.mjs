import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({resolve(specifier,context,next){return next(specifier==='./plexMusic'?'./plexMusic.ts':specifier,context);}});
const { connectMusicAccount, configureMusicClientId, resetMusicClientId, getMusicAccount, disconnectMusicAccount, setMusicAccountOwner, listAccountPlaylists } = await import('../src/lib/musicAccountPlaylists.ts');
const {parseMusicPlaylist,MUSIC_PROVIDERS}=await import('../src/lib/externalMusic.ts');
const id1='01234567-0123-4567-89ab-0123456789ab',id2='11234567-0123-4567-89ab-0123456789ab',id3='21234567-0123-4567-89ab-0123456789ab';
const entry=(id,name)=>({type:'playlists',id,attributes:{name}});
let channel,authParams,evil=false,failFavorites=false,tokenCalls=0,apiCalls=0;
globalThis.location={origin:'https://mss.example.com'};
globalThis.BroadcastChannel=class{constructor(state){this.state=state;channel=this;}close(){}};
globalThis.window={setTimeout,open(){return {location:{set href(value){const url=new URL(value);assert.equal(url.origin,'https://login.tidal.com');authParams=url.searchParams;assert.equal(authParams.get('code_challenge_method'),'S256');assert.equal(authParams.get('scope'),'user.read collection.read playlists.read');assert.equal(authParams.get('redirect_uri'),'https://mss.example.com/music-oauth.html');queueMicrotask(()=>channel.onmessage({data:{state:channel.state,code:'test-code'}}));}},close(){}}}};
globalThis.fetch=async (input,init)=>{const u=new URL(input);let body;
 if(u.origin==='https://auth.tidal.com'){tokenCalls++;assert.equal(u.pathname,'/v1/oauth2/token');const p=init.body;assert.equal(p.get('client_id'),'a'.repeat(32));assert.equal(p.get('code'),'test-code');assert.ok(!p.has('client_secret'));const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(p.get('code_verifier'))));assert.equal(Buffer.from(digest).toString('base64url'),authParams.get('code_challenge'));body={access_token:'tidal-token',refresh_token:'refresh-test',expires_in:3600};}
 else {apiCalls++;assert.equal(u.origin,'https://openapi.tidal.com');assert.equal(init.headers.Authorization,'Bearer tidal-token');assert.equal(init.redirect,'error');assert.ok(!u.href.includes('tidal-token'));
 if(u.pathname==='/v2/users/me')body={data:{id:'42',attributes:{username:'Musique',country:'FR'}}};
 else if(u.pathname==='/v2/playlists'&&u.searchParams.has('filter[id]')){assert.equal(u.searchParams.get('filter[id]'),id3);body={data:[entry(id3,'Favori sans détail')]};}
 else if(u.pathname==='/v2/playlists'){assert.equal(u.searchParams.get('filter[r.owners.id]'),'42');body=u.searchParams.has('page[cursor]')?{data:[entry(id2,'Créée 2')]}:{data:[entry(id1,'Créée 1')],links:{next:evil?'https://evil.example/steal':'?filter%5Br.owners.id%5D=42&page%5Bcursor%5D=next'}};}
 else if(u.pathname==='/v2/userCollectionPlaylists/42/relationships/items'){if(failFavorites)return {ok:false,status:403};body={data:[{type:'playlists',id:id1},{type:'playlists',id:id3}],included:[entry(id1,'Créée 1')]};}
 else throw Error('unexpected '+u.pathname);}
 return {ok:true,json:async()=>body};};
assert.ok(MUSIC_PROVIDERS.includes('tidal'));assert.equal(parseMusicPlaylist('tidal','https://tidal.com/browse/playlist/'+id1).embed,'https://embed.tidal.com/playlists/'+id1);assert.equal(parseMusicPlaylist('tidal','https://evil.example/playlist/'+id1),null);
setMusicAccountOwner('owner-a');configureMusicClientId('tidal','a'.repeat(32));let a=await connectMusicAccount('tidal','owner-a');assert.equal(a.name,'Musique');assert.equal(a.playlists.length,3);assert.equal(tokenCalls,1);assert.equal(getMusicAccount('tidal','owner-b'),null);
a=await connectMusicAccount('tidal','owner-a',true);assert.equal(a.playlists.length,3);assert.equal(tokenCalls,1);
failFavorites=true;a=await connectMusicAccount('tidal','owner-a',true);assert.equal(a.playlists.length,2);assert.match(a.warning,/403/);
evil=true;const partial=await listAccountPlaylists('tidal','tidal-token');assert.equal(partial.length,0); // unsafe next link rejected, no token sent off-origin
assert.ok(apiCalls>4);disconnectMusicAccount('tidal','owner-a');assert.equal(getMusicAccount('tidal','owner-a'),null);setMusicAccountOwner('owner-b');resetMusicClientId('tidal');
console.log('TIDAL V1 = OK (PKCE, owned + favorite playlists, pagination, origin validation, refresh, disconnect, account isolation)');
