const fs=require('fs');const path=require('path');const os=require('os');const assert=require('assert');const ts=require('typescript');
const files=['types','groupDraw','poolStandings','engine'];const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mss-p17-'));
for(const base of files){const source=fs.readFileSync(path.join(__dirname,`../src/lib/tournaments/${base}.ts`),'utf8');const transpiled=ts.transpileModule(source,{fileName:base+'.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}});fs.writeFileSync(path.join(dir,base+'.js'),transpiled.outputText);}
const {createTournamentDraft,buildInitialMatches,submitResult,getPlayableMatches}=require(path.join(dir,'engine.js'));
const cases=[];
function tournament(players,groups,qualifiers){return createTournamentDraft({name:'Test P17',source:'local',players:Array.from({length:players},(_,i)=>({id:`p${i+1}`,name:`Joueur ${i+1}`,rating:players-i})),game:{mode:'x01',rules:{}},stages:[{type:'round_robin',groups,rounds:1,qualifiersPerGroup:qualifiers,groupAssignments:Array.from({length:groups},(_,g)=>Array.from({length:players/groups},(_,i)=>`p${g*(players/groups)+i+1}`))},{type:'single_ko'}],viewKind:'groups_ko'});}
function play(t,ms,m,w){const a=m.aPlayerId,b=m.bPlayerId;assert.ok(w===a||w===b,`invalid chosen winner ${w}`);const result=submitResult({tournament:t,matches:ms,matchId:m.id,winnerId:w,historyMatchId:null,scoreA:w===a?2:0,scoreB:w===b?2:0});return result;}
for(const [size,groups,q] of [[8,2,2],[16,4,2],[12,3,2],[8,4,1]]){
 let t=tournament(size,groups,q), ms=buildInitialMatches(t);let safety=0;
 let groupsOnly=ms.filter(m=>m.phase==='groups' && m.status!=='done');
 while(groupsOnly.length && safety++<500){const m=groupsOnly[0]; const winner=m.aPlayerId==='__BYE__'?m.bPlayerId:m.aPlayerId;({tournament:t,matches:ms}=play(t,ms,m,winner));groupsOnly=ms.filter(m=>m.phase==='groups' && m.status!=='done' && m.aPlayerId!=='__BYE__' && m.bPlayerId!=='__BYE__');}
 assert.ok(safety<500,'group stage stuck');
 const round0=ms.filter(m=>m.phase==='ko' && m.roundIndex===0 && m.aPlayerId!=='__BYE__' && m.bPlayerId!=='__BYE__');
 assert.ok(round0.length>0,`${size}-${groups}-${q}: missing KO matches`);
 for(const m of round0) {
   const src=ms.filter(x=>x.phase==='groups');
   const findGroup=(pid)=>src.find(x=>x.aPlayerId===pid||x.bPlayerId===pid)?.groupIndex;
   if(groups>1 && q===2) assert.notEqual(findGroup(m.aPlayerId),findGroup(m.bPlayerId),'same-group first-round KO');
 }
 const koRoundCount=new Set(ms.filter(m=>m.phase==='ko').map(m=>m.roundIndex)).size;
 for(let r=0;r<koRoundCount;r++){
   const queue=ms.filter(m=>m.phase==='ko' && m.roundIndex===r && m.status==='pending' && m.aPlayerId!=='__BYE__' && m.bPlayerId!=='__BYE__');
   for(const candidate of queue){
     const m=ms.find(x=>x.id===candidate.id);
     const winner=m.bPlayerId; const loser=m.aPlayerId;
     ({tournament:t,matches:ms}=play(t,ms,m,winner));
     const advanced=ms.find(x=>x.id===m.nextMatchId);
     if(advanced){const slot=m.nextSlot==='a'?'aPlayerId':'bPlayerId';assert.equal(advanced[slot],winner,`wrong advancement round ${r}`);assert.notEqual(advanced[slot],loser,'loser advanced');}
   }
 }
 assert.equal(ms.filter(m=>m.phase==='ko'&&m.roundIndex===koRoundCount-1&&m.status==='done').length,1,'no final winner');
 cases.push({players:size,groups,qualifiers:q,round0:round0.length,koRounds:koRoundCount,champion:ms.find(m=>m.phase==='ko'&&m.roundIndex===koRoundCount-1)?.winnerId});
}
const t=tournament(8,2,2), ms=buildInitialMatches(t), match=ms.find(m=>m.phase==='groups');assert.throws(()=>submitResult({tournament:t,matches:ms,matchId:match.id,winnerId:'wrong',historyMatchId:null}),/vainqueur/);
console.log('PASS P17 KO advancement & qualifier crossing',cases);
