import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { registerHooks } from "node:module";
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(s.startsWith(".")&&!/\.(ts|tsx|js|mjs|json|m4a|mp3|wav|webp|png)$/i.test(s))return n(s+".ts",c);throw e;}},load(url,c,n){if(/\.(m4a|mp3|wav|webp|png)$/.test(url))return {format:"module",shortCircuit:true,source:"export default "+JSON.stringify(url)};return n(url,c);}});
const {X01_INTRO_GAIN,X01_CROWD_GAIN,createX01CrowdCelebration}=await import("../src/lib/x01v3/x01CrowdCelebration.ts");
const {resolveAudioVolume,DEFAULT_AUDIO_PREFERENCES}=await import("../src/lib/audioPreferences.ts");
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
approx(X01_INTRO_GAIN,.70);approx(X01_CROWD_GAIN,.95);
const prefs=DEFAULT_AUDIO_PREFERENCES;
approx(resolveAudioVolume(.75*X01_INTRO_GAIN,"arcade",prefs),.525);
approx(resolveAudioVolume(.75*X01_CROWD_GAIN,"arcade",prefs),.7125);
approx(resolveAudioVolume(.75*X01_CROWD_GAIN,"arcade",{...prefs,gameplaySfxVolume:.5}),.35625);
assert.equal(resolveAudioVolume(.75*X01_CROWD_GAIN,"arcade",{...prefs,masterEnabled:false}),0);
assert.equal(resolveAudioVolume(.75*X01_CROWD_GAIN,"arcade",{...prefs,arcadeSfxEnabled:false}),0);
for(const page of ["X01Play","X01PlayV3"]){
 const src=readFileSync(new URL("../src/pages/"+page+".tsx",import.meta.url),"utf8");
 assert.match(src,/playPublicSound\("game-intro\.mp3", \{ volume: sfxVolume \* X01_INTRO_GAIN \}\)/);
}
const overlay=readFileSync(new URL("../src/lib/x01v3/x01LegOverlayV3.tsx",import.meta.url),"utf8");
assert.match(overlay,/X01_CROWD_GAIN, "arcade", audioPrefs/);
assert.match(overlay,/subscribeAudioPreferences\(setAudioPrefs\)/);
assert.match(overlay,/avatars=\{replayAvatars\}/);
const recap=readFileSync(new URL("../src/components/X01TransitionRecap.tsx",import.meta.url),"utf8");
for(const asset of ["stats_compact_v44_fr.webp","stats_compact_v44_en.webp","stats_wide_v43_fr.webp","stats_wide_v43_en.webp"]){
 assert.ok(recap.includes(asset));
 assert.ok(existsSync(new URL("../src/assets/x01-stats-header/"+asset,import.meta.url)));
}
for(const token of ["xfs-end-line","ProfileAvatar","Résumé du set","Détails legs","X01RoundTable","avgRemain","Checkout %"])assert.ok(recap.includes(token),token);
console.log("X01 P3: isolated intro and crowd gain, master/arcade mute, existing artwork, recap navigation wiring OK");
const {summarizeHoldBreak}=await import("../src/lib/x01FloatingStats.ts");
const legs=[{visits:[{sideId:"A"},{sideId:"A",finish:true}]},{visits:[{sideId:"B"},{sideId:"A",finish:true}]},{visits:[{sideId:"A"},{sideId:"B",finish:true}]}];
assert.deepEqual(summarizeHoldBreak(legs,"A",2,false),{holds:1,breaks:1,started:2,receiving:1,holdRate:50,breakRate:100});
assert.equal(summarizeHoldBreak(legs,"A",2,true),null);
assert.equal(summarizeHoldBreak(legs,"A",3,false),null);
console.log("X01 P3: hold/break only for complete duels — OK");
