// Compile the two modules with tsc --strict --target es2020 --module commonjs --outDir <dir>, then pass <dir> here.
const assert=require('node:assert/strict');const path=require('node:path');const dir=path.resolve(process.argv[2]);
const {publishP19,answerCoachP19,summarizeDartSets}=require(path.join(dir,'AwenaCoachP19.js'));
const {publishTrainingCoach,answerTrainingCoach}=require(path.join(dir,'AwenaCoachP18.js'));
let reads=0; const context={route:'looper_play',sport:'darts'};
let release=publishP19('looper_play',()=>{reads++;return {...context,key:'turn-1',title:'LOOPER',situation:'1 vie',advice:'Viser D16',detail:'Bouclier absent'};});
assert.equal(answerCoachP19('règles X01',context),undefined);assert.equal(reads,0);
const short=answerCoachP19('que viser ?',context);assert.match(short.text,/D16/);assert.doesNotMatch(short.text,/Bouclier absent/);
assert.match(answerCoachP19(short.actions[0].prompt,context).text,/Bouclier absent/);
assert.match(answerCoachP19('oui',{...context,extra:{awenaKnowledgeTopic:short.knowledgeTopic}}).text,/Bouclier absent/);
assert.equal(answerCoachP19('oui',context),undefined);assert.equal(answerCoachP19('conseil',{...context,sport:'pingpong'}),undefined);
const release2=publishP19('looper_play',()=>({...context,key:'turn-2',title:'LOOPER',situation:'2 vies',advice:'S20',detail:'nouveau'}));release();assert.equal(answerCoachP19(short.actions[0].prompt,context),undefined);assert.match(answerCoachP19('conseil',context).text,/S20/);release2();assert.equal(answerCoachP19('conseil',context),undefined);
const comp=summarizeDartSets([{id:'a',name:'A',sessions:3,measuredCount:2,average:70,best:{score:80}},{id:'b',name:'B',sessions:1,measuredCount:0,average:null,best:null}],{id:'a',name:'A'});assert.match(comp.summary,/1 matériel/);assert.match(comp.detail,/A \(actuel\)/);assert.match(comp.detail,/indisponible/);assert.match(comp.detail,/ne prouvent pas/);
let comparisons=0;const stop=publishTrainingCoach(()=>({id:'test',title:'Test',session:'s1',target:'D16',objective:'cible',darts:0,score:'',performance:null,final:false,rules:[],format:'',next:'',previous:null,exact:0,misses:0,unknown:0,compareSets:()=>{comparisons++;return comp;}}));const tc={route:'training_mode',sport:'darts'};
assert.ok(answerTrainingCoach('conseil',tc));assert.equal(comparisons,0);const c=answerTrainingCoach('compare mes dartsets',tc);assert.match(c.text,/DartSet actuel/);assert.equal(comparisons,1);assert.match(answerTrainingCoach(c.actions[0].prompt,tc).text,/record/);assert.match(answerTrainingCoach('oui',{...tc,extra:{awenaKnowledgeTopic:c.knowledgeTopic}}).text,/record/);stop();assert.equal(answerTrainingCoach('compare mes dartsets',tc),undefined);
console.log('22 assertions P19 OK');

const weighted=summarizeDartSets([{id:'a',key:'a-22',name:'A 22g',sessions:1,measuredCount:1,average:70,best:{score:70}},{id:'a',key:'a-24',name:'A 24g',sessions:1,measuredCount:1,average:80,best:{score:80}}],{id:'a',key:'a-24',name:'A 24g'});assert.doesNotMatch(weighted.detail,/A 22g \(actuel\)/);assert.match(weighted.detail,/A 24g \(actuel\)/);console.log('2 assertions DartSet poids OK');
