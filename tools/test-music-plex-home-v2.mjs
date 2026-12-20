import './register-typescript-relative-imports.mjs';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({resolve(specifier,context,next){return next(specifier==='./plexMusic'?'./plexMusic.ts':specifier,context);}});
const {connectMusicAccount,switchPlexMusicProfile,getMusicAccount,getPlexPlayback,setMusicAccountOwner,configureMusicClientId,resetMusicClientId,accountClientIds}=await import('../src/lib/musicAccountPlaylists.ts');
const base='https://nas.plex.direct:32400';
const popup={location:{href:''},close(){},opener:{}};globalThis.window={open:()=>popup};
let calls=[],failServer=false;globalThis.fetch=async (input,init)=>{
 const u=new URL(input),token=init.headers['X-Plex-Token'];calls.push({u,token});let body;
 if(u.pathname==='/api/v2/pins')body={id:1,code:'pin',expiresIn:180};
 else if(u.pathname==='/api/v2/pins/1')body={authToken:'root'};
 else if(u.pathname==='/api/v2/home/users'){assert.equal(token,'root');body={users:[{id:1,title:'Admin',admin:true},{id:2,uuid:'abcdef1234567890',title:'Musique',protected:true}]};}
 else if(u.pathname==='/api/v2/home/users/abcdef1234567890/switch'){assert.equal(token,'root');assert.equal(init.method,'POST');if(u.searchParams.get('pin')!=='1234')return {ok:false,status:403};body={authToken:'music'};}
 else if(u.pathname==='/api/v2/user')body={username:token==='music'?'Musique':'Admin'};
 else if(u.pathname==='/api/v2/resources')body=[{provides:'server',clientIdentifier:'nas',name:'NAS',accessToken:token==='music'?'music-server':'admin-server',connections:[{uri:base}]}];
 else if(u.pathname==='/playlists'){if(failServer)return {ok:false,status:401};assert.equal(u.searchParams.get('playlistType'),'audio');body={MediaContainer:{Metadata:token==='music-server'?[{ratingKey:'1',playlistType:'audio',title:'Rock',smart:true},{ratingKey:'2',playlistType:'video',title:'Films'}]:[]}};}
 else throw Error('unexpected '+u.pathname);
 return {ok:true,json:async()=>body};
};
setMusicAccountOwner('mss-a');let a=await connectMusicAccount('plexamp','mss-a');assert.equal(a.name,'Admin');assert.equal(a.playlists.length,0);assert.equal(a.profiles.length,2);assert.match(a.warning,/profil Plex Home/);assert.match(a.diagnostics[0],/aucune playlist/);
await assert.rejects(switchPlexMusicProfile('mss-a','2',''),/PIN/);await assert.rejects(switchPlexMusicProfile('mss-a','2','0000'),/403/);assert.equal(getMusicAccount('plexamp','mss-a').name,'Admin');
a=await switchPlexMusicProfile('mss-a','2','1234');assert.equal(a.name,'Musique');assert.equal(a.activeProfile,'2');assert.equal(a.playlists.length,1);assert.match(a.playlists[0].name,/Rock/);assert.ok(calls.some(c=>c.u.searchParams.get('type')==='15'&&c.token==='music-server'));assert.ok(!calls.some(c=>c.u.href.includes('music-server')));
a=await connectMusicAccount('plexamp','mss-a',true);assert.equal(a.activeProfile,'2');assert.equal(a.playlists.length,1);assert.equal(a.name,'Musique');
failServer=true;a=await connectMusicAccount('plexamp','mss-a',true);assert.equal(a.activeProfile,'2');assert.equal(a.playlists.length,0);assert.match(a.diagnostics[0],/HTTP 401/);assert.equal(a.profiles.length,2);
setMusicAccountOwner('mss-b');assert.equal(getMusicAccount('plexamp','mss-a'),null);await assert.rejects(switchPlexMusicProfile('mss-a','2','1234'));
assert.throws(()=>configureMusicClientId('youtube','secret'));assert.throws(()=>configureMusicClientId('spotify','secret'));configureMusicClientId('youtube','test.apps.googleusercontent.com');assert.equal(accountClientIds.youtube,'test.apps.googleusercontent.com');assert.throws(()=>configureMusicClientId('spotify','a'.repeat(32)),/retiré/);assert.equal(accountClientIds.spotify,undefined);resetMusicClientId('youtube');resetMusicClientId('spotify');assert.equal(accountClientIds.youtube,'');assert.equal(accountClientIds.spotify,undefined);
console.log('PLEX HOME V2 = OK (profiles, protected PIN, scoped tokens, smart/audio-only playlists, diagnostics, refresh, account isolation, OAuth public IDs)');
