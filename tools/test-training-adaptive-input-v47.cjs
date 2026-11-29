// Run with node tools/test-training-adaptive-input-v47.cjs after npm install.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {standardTrainingInput,usefulTrainingDarts,fixedTrainingTargets,sectorTrainingTargets,sequenceTrainingTargets,allDoubleTrainingTargets}=require('../src/training/lib/adaptiveTrainingInput.ts');
const {normalizeTrainingDart}=require('../src/training/lib/trainingDarts.ts');
const {TRAINING_EXERCISE_CATALOG}=require('../src/training/catalog/trainingExerciseCatalog.ts');
const t=(v,mult)=>({v,mult});
assert.deepEqual(usefulTrainingDarts(fixedTrainingTargets('T20'),[]),[t(20,3)]);
assert.deepEqual(usefulTrainingDarts(sectorTrainingTargets(25),[]),[t(25,1),t(25,2)]);
assert.deepEqual(usefulTrainingDarts(sectorTrainingTargets(20),[]),[t(20,1),t(20,2),t(20,3)]);
assert.equal(usefulTrainingDarts(allDoubleTrainingTargets(),[]).length,21);
const seq=sequenceTrainingTargets(['T20','T19','T18'],0);
assert.deepEqual(usefulTrainingDarts(seq,[]),[t(20,3)]);
assert.deepEqual(usefulTrainingDarts(seq,[t(20,1),t(0,1)]),[t(20,3)]);
assert.deepEqual(usefulTrainingDarts(seq,[t(20,3)]),[t(19,3)]);
assert.deepEqual(usefulTrainingDarts(seq,[t(20,3),t(19,3)]),[t(18,3)]);
assert.deepEqual(usefulTrainingDarts(seq,[t(20,3),t(19,3),t(18,3)]),[]);
assert.deepEqual(usefulTrainingDarts(seq,[t(20,3)]),[t(19,3)]); // undo last hit
assert.equal(standardTrainingInput({engine:'checkout'},0),undefined);
assert.equal(standardTrainingInput({engine:'score_darts'},0),undefined);
assert.equal(normalizeTrainingDart(t(19,1)).score,19); // off-target remains real evidence
assert.equal(sequenceTrainingTargets(['bad'],0),undefined);
let tested=0;
for(const exercise of TRAINING_EXERCISE_CATALOG){
 if(exercise.engine==='sequence' || exercise.engine==='target_hits'){
  const profile=standardTrainingInput(exercise,0);
  assert.ok(profile,`missing profile: ${exercise.id}`);
  assert.ok(usefulTrainingDarts(profile,[]).length,`missing keys: ${exercise.id}`);
  if(exercise.engine==='sequence') for(let i=0;i<exercise.sequence.length;i++) assert.ok(usefulTrainingDarts(standardTrainingInput(exercise,i),[]).length,`${exercise.id}:${i}`);
  tested++;
 }else assert.equal(standardTrainingInput(exercise,0),undefined);
}
console.log(`PASS: adaptive input, target transitions, undo, exact impact and ${tested} standard target exercises.`);
