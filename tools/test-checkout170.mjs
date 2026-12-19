import assert from "node:assert/strict";
// Node 24 supports TS stripping; use an isolated copy with explicit extension for the Vite import.
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const dir=mkdtempSync(join(tmpdir(),"mss-checkout170-"));
try {
 for(const f of ["engine","checkout170"]){
  const s=readFileSync(new URL("../src/lib/scoreRace/"+f+".ts",import.meta.url),"utf8").replace('"./engine"','"./engine.ts"');
  writeFileSync(join(dir,f+".ts"),s);
 }
 const e=await import(pathToFileURL(join(dir,"checkout170.ts")).href);
 const t={v:20,mult:3},d={v:20,mult:2},bull={v:25,mult:2},miss={v:0,mult:1};
 const r={target:4,carry:true},players=[{id:"A",name:"A"},{id:"B",name:"B"}];
 let x=e.evaluateCheckout({closed:0,remaining:40},[d,t,t],r);
 assert.equal(x.closed,1);assert.equal(x.remaining,50);assert.equal(x.segments[0].closed,true);assert.equal(x.segments[1].attempt,2);
 x=e.evaluateCheckout({closed:0,remaining:40},[d,t,t],{...r,carry:false});assert.equal(x.used,1);assert.equal(x.remaining,170);assert.equal(x.stopped,true);
 x=e.evaluateCheckout({closed:0,remaining:40},[{v:20,mult:1},{v:20,mult:1}],r);assert.equal(x.bust,true);assert.equal(x.remaining,40);
 x=e.evaluateCheckout({closed:0,remaining:41},[d],r);assert.equal(x.bust,true);assert.equal(x.remaining,41);
 x=e.evaluateCheckout({closed:0,remaining:40},[t],r);assert.equal(x.bust,true);assert.equal(x.remaining,40);
 x=e.evaluateCheckout({closed:3,remaining:50},[bull,t,t],r);assert.equal(x.won,true);assert.equal(x.used,1);assert.equal(x.remaining,0);
 let s=e.emptyCheckout();const play=(ds)=>{for(const dart of ds)s=e.pushCheckout(players,r,s,dart);s=e.commitCheckout(players,r,s,10+s.visits.length);};
 play([t,t,bull]);play([miss,miss,miss]);play([t,t,bull]);play([miss,miss,miss]);play([t,t,bull]);play([miss,miss,miss]);
 let q=e.deriveCheckout(players,r,s.visits);assert.deepEqual(q.stats.map(p=>p.closed),[3,0]);assert.deepEqual(q.stats.map(p=>p.remaining),[170,170]);
 play([t,t,bull]);q=e.deriveCheckout(players,r,s.visits);assert.equal(q.winnerId,"A");assert.equal(q.finished,true);assert.deepEqual(q.stats.map(p=>p.closed),[4,0]);assert.equal(q.stats[0].darts,12);
 const clone=JSON.parse(JSON.stringify(s));assert.deepEqual(e.deriveCheckout(players,r,clone.visits),q);
 const undo=e.undoCheckout(s,players);assert.equal(undo.visits.length,6);assert.equal(undo.currentThrow.length,2);assert.equal(e.deriveCheckout(players,r,undo.visits).finished,false);
 const partial=e.pushCheckout(players,r,e.emptyCheckout(),t);assert.equal(e.commitCheckout(players,r,partial,1),partial);
 // Partial volée closure followed by next 170 in same turn.
 s=e.emptyCheckout();play([t,t,{v:10,mult:1}]);play([miss,miss,miss]);play([d,t,t]);q=e.deriveCheckout(players,r,s.visits);
 assert.equal(q.stats[0].closed,1);assert.equal(q.stats[0].remaining,50);assert.equal(q.stats[1].remaining,170);
 const bot=e.botCheckoutDart(50,1,"pro",()=>0);assert.deepEqual(bot,bull);
 console.log("Checkout 170: 12 scénarios validés");
} finally{rmSync(dir,{recursive:true,force:true});}
