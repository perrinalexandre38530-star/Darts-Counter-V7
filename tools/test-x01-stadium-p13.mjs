import assert from 'node:assert/strict';
import {createX01Ambience,X01_CHANT_CLIPS} from '../src/lib/x01v3/x01Ambience.ts';
const made=[];
const player=createX01Ambience(src=>{
 const a={src,volume:0,preload:'',onended:null,onerror:null,currentTime:0,duration:30,paused:true,
 play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;}};
 made.push(a);return a;
},()=>0,['ordinary-a','ordinary-b']);
try {
 player.update(true,.2);await Promise.resolve();
 assert.equal(made.length,4); // two active, two preloaded
 const [a,b,c,d]=made;
 assert.equal(a.paused,false);assert.equal(b.paused,true);
 assert.equal(c.src,X01_CHANT_CLIPS[0]);assert.equal(d.src,'ordinary-a');
 a.currentTime=23;c.currentTime=20;
 player.update(true,.2);await Promise.resolve();
 assert.equal(b.paused,false);assert.equal(d.paused,false);
 b.currentTime=.7;d.currentTime=.7;
 player.update(true,.2);
 assert.equal(a.volume,.2);assert.ok(b.volume>0);
 a.currentTime=26;c.currentTime=24;b.currentTime=3;d.currentTime=3;
 player.update(true,.2);
 a.currentTime=28;c.currentTime=26;b.currentTime=5;d.currentTime=5;
 player.update(true,.2);
 assert.ok(a.volume>0&&a.volume<.2);assert.ok(b.volume>0&&b.volume<.2);
 const stale=b.onended;
 player.stop();assert.ok(made.every(x=>x.paused));stale?.();
 assert.ok(made.every(x=>x.paused));
} finally {player.stop();}
console.log('P13: preload, early overlap, crossfade, repeat/alternation, stop OK');
