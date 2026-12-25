import assert from 'node:assert/strict';
import fs from 'node:fs';
import {isAndroidAudioRuntime,shouldListenForAwena,setMusicVoiceActivity,isMusicVoiceProtected} from '../src/lib/musicVoiceActivity.ts';
const runtimes=[['android','',true],['web','Mozilla/5.0 (Linux; Android 14) Chrome/131',true],['web','Mozilla/5.0 (Linux; Android 13) Firefox/130',true],['web','Mozilla/5.0 (Windows NT 10.0) Chrome/131',false],['ios','iPhone',false]];
let count=0;
for(const [platform,ua,android] of runtimes){
 assert.equal(isAndroidAudioRuntime(platform,ua),android);count++;
 for(const enabled of [false,true])for(const visible of [false,true])for(const inGame of [false,true])for(const musicProtected of [false,true])for(const explicit of [false,true]){
  assert.equal(shouldListenForAwena({enabled,visible,inGame,musicProtected,explicit,android}),enabled&&visible&&!inGame&&(!android||!musicProtected||explicit));count++;
 }
}
const owner={};setMusicVoiceActivity(owner,true);assert.equal(isMusicVoiceProtected(),true);setMusicVoiceActivity(owner,false);assert.equal(isMusicVoiceProtected(),false);
const overlay=fs.readFileSync(new URL('../src/awena/components/AwenaOverlay.tsx',import.meta.url),'utf8');
assert.match(overlay,/androidVoice=isAndroidAudioRuntime\(Capacitor.getPlatform\(\)/);
assert.match(overlay,/acquireAwenaAudioFocus\("microphone"/);
const speech=fs.readFileSync(new URL('../src/awena/AwenaSpeechRecognition.ts',import.meta.url),'utf8');
assert.match(speech,/terminalError \? 2000 : 420/);
assert.match(speech,/service-not-allowed/);
console.log(`PASS P46: ${count} runtime and policy assertions; integration guards.`);
