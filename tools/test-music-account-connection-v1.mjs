import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({resolve(specifier,context,next){return next(specifier==='./plexMusic'?'./plexMusic.ts':specifier,context);}});
const { connectMusicAccount, configureMusicClientId, disconnectMusicAccount, getMusicAccount, listAccountPlaylists, setMusicAccountOwner, subscribeMusicAccounts } = await import('../src/lib/musicAccountPlaylists.ts');
let revoked = false;
let requests = [];
globalThis.window = {google:{accounts:{oauth2:{initTokenClient:({callback})=>({requestAccessToken:()=>callback({access_token:'test-token',expires_in:3600})}), revoke:()=>{revoked=true;}}}}};
globalThis.fetch = async (input, init) => {
  const url = new URL(input); requests.push([url.pathname,init.headers.Authorization]);
  const response = url.pathname.endsWith('/channels') ? {items:[{snippet:{title:'Compte test'}}]} : url.hostname==='www.googleapis.com' ? (url.searchParams.has('pageToken')?{items:[{id:'PL2',snippet:{title:'Deuxième'}}]}:{items:[{id:'PL1',snippet:{title:'Première'}}],nextPageToken:'page2'}) : url.searchParams.get('offset')==='0'?{items:[{id:'a'.repeat(22),name:'Spotify 1'}],next:'next'}:{items:[{id:'b'.repeat(22),name:'Spotify 2'}],next:null};
  return {ok:true,json:async()=>response};
};
let changes = 0; const unsub=subscribeMusicAccounts(()=>changes++);
configureMusicClientId('youtube','test.apps.googleusercontent.com');setMusicAccountOwner('mss-a');
const account = await connectMusicAccount('youtube','mss-a');
assert.equal(account.name,'Compte test');
assert.equal(account.playlists.length,2);
assert.equal(getMusicAccount('youtube','mss-a'),account);
assert.equal(getMusicAccount('youtube','mss-b'),null);
assert.ok(requests.every(([,authorization])=>authorization==='Bearer test-token'));
assert.equal((await connectMusicAccount('youtube','mss-a',true)).playlists.length,2);
const beforeRetired = requests.length; await assert.rejects(listAccountPlaylists('spotify','spotify-token'),/retiré/); assert.equal(requests.length,beforeRetired);
disconnectMusicAccount('youtube','mss-a');
assert.equal(getMusicAccount('youtube','mss-a'),null); assert.equal(revoked,false); // local disconnect must not revoke Google Drive grants
await connectMusicAccount('youtube','mss-a');
setMusicAccountOwner('mss-b');
assert.equal(getMusicAccount('youtube','mss-a'),null);assert.equal(getMusicAccount('youtube','mss-b'),null);
assert.ok(changes>=4);unsub();
console.log('MUSIC ACCOUNT CONNECTION V1 = OK (mock OAuth, pagination, refresh, disconnect, account isolation)');
