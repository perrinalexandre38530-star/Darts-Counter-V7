import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const settings=read('src/pages/Settings.tsx');
const audio=read('src/components/settings/AudioSettingsPanel.tsx');
const bandcamp=read('src/components/settings/BandcampPilot.tsx');
// Regression: a nested component type is recreated on every Settings render.
assert.match(settings,/\{tab === "audio" && <AudioSettingsPanel\s*\/>\}/);
assert.doesNotMatch(settings,/function StartupIntroSection\s*\(|<StartupIntroSection\s*\/>/);
// Execute the actual effect bodies using simple refs and stubbed account state.
function body(source,start,end){const from=source.indexOf(start);assert.ok(from>=0);const a=from+start.length;const b=source.indexOf(end,a);assert.ok(b>a);return source.slice(a,b);}
const providerEffect=new Function('musicAuth','providerOwner','providerManuallySelected','getAudioPreferences','readMusicAccountHint','setProviderTab',body(audio,'React.useLayoutEffect(() => {','}, [musicAuth.ready, musicAuth.status, musicAuth.userId]);'));
const providerOwner={current:undefined},manual={current:true};let tab='bandcamp-pilot';
const provider=(ready,status,userId)=>providerEffect({ready,status,userId},providerOwner,manual,()=>({musicProvider:'plex'}),()=>null,t=>{tab=t});
provider(false,'checking',null);assert.equal(tab,'bandcamp-pilot');
provider(true,'signed_in','a');assert.equal(tab,'bandcamp-pilot');
provider(true,'checking',null);assert.equal(tab,'bandcamp-pilot');
provider(true,'signed_in','a');assert.equal(tab,'bandcamp-pilot');
provider(true,'signed_in','b');assert.equal(tab,'plex');assert.equal(manual.current,false);
assert.match(audio,/onClick=\{\(\)=>chooseProvider\('bandcamp-pilot'\)\}/);
const formEffect=new Function('auth','owner','reset',body(bandcamp,'React.useLayoutEffect(()=>{\n','},[auth.userId,auth.ready,auth.status,reset]);'));
const owner={current:undefined};let username='demo-user',password='demo-pass',resets=0;
const form=(ready,status,userId)=>formEffect({ready,status,userId},owner,()=>{resets++;username='';password='';});
form(true,'signed_in','a');form(false,'checking',null);form(true,'checking',null);form(true,'signed_in','a');
assert.equal(username,'demo-user');assert.equal(password,'demo-pass');assert.equal(resets,0);
form(true,'signed_out',null);assert.equal(resets,1);assert.equal(username,'');assert.equal(password,'');
form(true,'signed_in','b');assert.equal(resets,2);
assert.doesNotMatch(bandcamp,/localStorage|sessionStorage|indexedDB/);
assert.match(bandcamp,/type="password"/);assert.match(bandcamp,/active\.current\?\.abort\(\);active\.current=null;credentials\.current=null/);
assert.match(bandcamp,/target="_blank" rel="noopener noreferrer"/);
assert.match(bandcamp,/setPlaylists\(items\);setUsername\(''\);setPassword\(''\)/);
console.log('P16 HF1: stable Settings component, manual provider selection, same-account refresh, account switch/logout, memory-only credentials OK (effect simulation + source checks)');
