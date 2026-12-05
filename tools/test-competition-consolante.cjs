const fs=require('fs');const ts=require('typescript');const assert=require('assert');
require.extensions['.ts']=(mod,filename)=>{const src=fs.readFileSync(filename,'utf8');const js=ts.transpileModule(src,{fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;mod._compile(js,filename)};
const {createTournamentDraft,buildInitialMatches,submitResult,getPlayableMatches}=require('../src/lib/tournaments/engine.ts');
const BYE='__BYE__',TBD='__TBD__';
function run({format='single_elim',entryMode='all',bottomPerGroup=1,rounds=1,n=8,groups=2,q=2}){
 const players=Array.from({length:n},(_,i)=>({id:`p${i+1}`,name:`Player ${i+1}`}));
 const assignments=Array.from({length:groups},(_,g)=>players.slice(g*4,(g+1)*4).map(x=>x.id));
 const tour=createTournamentDraft({name:'Test',source:'local',players,game:{mode:'x01',rules:{}},viewKind:'groups_ko',stages:[{id:'rr',type:'round_robin',role:'groups',groups,rounds:1,qualifiersPerGroup:q,groupAssignments:assignments},{id:'ko',type:'single_elim',role:'ko'},{id:'rep',type:format==='single_elim'?'single_elim':'round_robin',role:'repechage'}],repechage:{enabled:true,format,entryMode,bottomPerGroup,rounds,name:'Consolante'}});
 let matches=buildInitialMatches(tour);
 const initialRep=matches.filter(m=>m.stageIndex===2);
 assert.equal(initialRep.length>0,format==='single_elim');
 for(const m of matches.filter(m=>m.stageIndex===0 && m.status!=='done')){
  // p1,p5 dominant group; always select first by ID; deterministic enough
  const res=submitResult({tournament:tour,matches,matchId:m.id,winnerId:m.aPlayerId,historyMatchId:null});matches=res.matches;
 }
 const rep=matches.filter(m=>m.stageIndex===2);
 const ko=matches.filter(m=>m.stageIndex===1);
 const qualifiers=new Set(ko.flatMap(m=>[m.aPlayerId,m.bPlayerId]).filter(id=>id!==TBD&&id!==BYE));
 const selected=new Set(rep.flatMap(m=>[m.aPlayerId,m.bPlayerId]).filter(id=>id!==TBD&&id!==BYE));
 assert.equal(qualifiers.size,groups*q,'expected qualifiers');
 assert.equal(selected.size,entryMode==='all'?n-groups*q:Math.min(bottomPerGroup,4-q)*groups,'expected consolante participants');
 for(const id of selected)assert(!qualifiers.has(id),'consolante participant qualified for main bracket '+id);
 assert.equal(format==='round_robin'?rep.length:initialRep.length,format==='round_robin'?(entryMode==='all'?6:1)*rounds:3);
 if(format==='round_robin'){
  const before=rep.map(m=>m.id).join('|');
  const some=rep.find(m=>m.status==='pending'&&m.aPlayerId!==BYE&&m.bPlayerId!==BYE);
  if(some){ const after=submitResult({tournament:tour,matches,matchId:some.id,winnerId:some.aPlayerId,historyMatchId:null}).matches;assert.equal(after.filter(m=>m.stageIndex===2).map(m=>m.id).join('|'),before,'duplicate round robin matches');}
 }
 if(format==='single_elim' && entryMode==='last_per_group'){
  assert(matches.filter(m=>m.stageIndex===2&&m.roundIndex===0).every(m=>m.aPlayerId!==TBD&&m.bPlayerId!==TBD),'round zero must be seeded');
 }
 console.log('PASS',JSON.stringify({format,entryMode,bottomPerGroup,rounds,rep:rep.length,entrants:selected.size}));
}
run({});run({format:'single_elim',entryMode:'last_per_group',bottomPerGroup:1});run({format:'round_robin',entryMode:'all'});run({format:'round_robin',entryMode:'last_per_group',bottomPerGroup:1,rounds:2});
