import assert from "node:assert/strict";
import { parseMatchConnectJSON } from "../src/lib/matchConnect/normalize.ts";

const sample = {
 schema:"mss.match.v1",sport:"darts",mode:"x01",status:"finished",scoreUnit:"legs",
 provider:"dartcounter",externalMatchId:"example-01",
 players:[{name:"THOMAS",score:1},{name:"NICO",score:3,fastestLeg:18}],
 legs:[{winnerIndex:1,players:[{visits:[60,100]},{visits:[100,140],darts:6}]}],
};
const parse = (data:unknown) => parseMatchConnectJSON(JSON.stringify(data),{aName:"Nico",bName:"Thomas"});
const draft = parse(sample);
assert.equal(draft.scoreA,"3");
assert.equal(draft.scoreB,"1");
assert.equal(draft.legs[0]?.winner,"a");
assert.equal(draft.legs[0]?.visitsA,"100 / 140");
assert.equal(draft.legs[0]?.dartsB,"");
assert.equal(draft.source.verified,false);
assert.throws(()=>parse({...sample,players:[{name:"Other",score:3},{name:"Thomas",score:1}]}));
assert.throws(()=>parse({...sample,players:[{name:"Nico",score:0},{name:"Thomas",score:0}]}));
assert.throws(()=>parse({...sample,legs:[{winnerIndex:1,players:[{visits:[181]},{visits:[]}]}]}));
assert.throws(()=>parse({...sample,status:"playing"}));
assert.throws(()=>parse({...sample,scoreUnit:"sets"}));
assert.throws(()=>parse({...sample,players:[{name:"THOMAS",score:1,visits:[0]},{name:"NICO",score:3}]}));
assert.equal(parse({...sample,legs:[],players:[{name:"THOMAS",score:1,visits:[0]},{name:"NICO",score:3}]}).visitsB,"0");
console.log("MSS Match Connect P1 regression OK");
