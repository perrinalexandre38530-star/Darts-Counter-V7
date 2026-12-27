import assert from "node:assert/strict";
import fs from "node:fs";
import {PRIVATE_GUIDES,guideActions,exerciseNumber,guideAwenaIllustration} from "../src/training/academy/academyPrivateGuides.ts";
assert.equal(PRIVATE_GUIDES.length,10);
assert.equal(PRIVATE_GUIDES.reduce((n,g)=>n+g.pages,0),315);
assert.equal(new Set(PRIVATE_GUIDES.map(g=>g.id)).size,10);
const catalog=fs.readFileSync("src/training/catalog/trainingExerciseCatalog.ts","utf8")+fs.readFileSync("src/training/catalog/trainingLabExtendedRules.ts","utf8");
const numbers=[];let links=0;
for(const g of PRIVATE_GUIDES){
 assert.equal(g.sections[0].page,1);
 for(let i=0;i<g.sections.length;i++){assert.ok(g.sections[i].page<=g.pages);if(i)assert.ok(g.sections[i].page>g.sections[i-1].page);}
 for(let p=1;p<=g.pages;p++){
  if(g.id==="exercices"&&exerciseNumber(p))numbers.push(exerciseNumber(p));
  for(const a of guideActions(g.id,p)){
   links++;
   if(a.kind==="exercise")assert.ok(catalog.includes('"'+a.id+'"'),a.id);
   const img=guideAwenaIllustration(a);if(img)assert.ok(fs.existsSync("public/awena/academy/"+img),img);
  }
 }
}
assert.deepEqual(numbers,Array.from({length:150},(_,i)=>i+1));
assert.deepEqual(guideActions("exercices",8),[{kind:"technique",tab:"grip"}]);
assert.deepEqual(guideActions("exercices",88),[{kind:"exercise",id:"d16_8_hits"}]);
assert.deepEqual(guideActions("exercices",121),[{kind:"exercise",id:"checkout_do_170"}]);
assert.ok(links>180);
console.log("10 guides, 315 pages, 150 numéros continus, "+links+" liens (IDs et illustrations présents) : PASS");
