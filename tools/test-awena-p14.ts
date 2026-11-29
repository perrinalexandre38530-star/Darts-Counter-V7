import { publishDartsRules, answerActiveDarts } from '../src/awena/AwenaActiveDartsP14';
import { isAwenaInternalPrompt } from '../src/awena/AwenaLocalIntentsP9';
let count=0;
function check(ok: unknown) { if(!ok) throw new Error(`Assertion ${count+1}`); count++; }
const ctx={route:'x01_config_v3',sport:'darts'};
const fixture={route:ctx.route,mode:'x01',title:'X01',summary:'501 double',lines:['Sortie double']};
const detail=()=> 'Règles générales';
const clear=publishDartsRules(fixture);
const reply=answerActiveDarts('Quelles sont les règles de ma partie ?',ctx,detail);
check(reply?.text.includes('501 double'));check(reply?.actions?.length===1);
const token=reply!.actions![0].prompt!;
check(isAwenaInternalPrompt(token));check(answerActiveDarts(token,ctx,detail)?.text.includes('Sortie double'));
check(answerActiveDarts('oui',{...ctx,extra:{awenaKnowledgeTopic:reply?.knowledgeTopic}},detail)?.text.includes('Règles générales'));
check(!answerActiveDarts('règles du cricket',ctx,detail));check(!answerActiveDarts('oui',ctx,detail));
check(!answerActiveDarts('règles',{...ctx,sport:'petanque'},detail));check(!answerActiveDarts('règles',{...ctx,route:'games'},detail));
check(!answerActiveDarts('règles',{...ctx,mode:'killer',extra:{awenaModeTopic:'rules'}},detail));
const clear2=publishDartsRules({...fixture,summary:'301 libre'});clear();check(answerActiveDarts('règles',ctx,detail)?.text.includes('301 libre'));clear2();check(!answerActiveDarts('règles',ctx,detail));
console.log(`${count} assertions P14 réussies`);
