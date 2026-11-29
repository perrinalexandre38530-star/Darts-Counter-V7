import { localAwenaQuestion, isAwenaInternalPrompt, awenaLocalDetailLabel } from '../src/awena/AwenaLocalIntentsP9';
import { dartsGameRegistry } from '../src/games/dartsGameRegistry';
import { awenaRulesCoverage } from '../src/awena/AwenaDetailedKnowledge';
const yes = {fr:'oui',en:'yes',es:'sí',de:'ja',it:'sì',nl:'ja',pt:'sim',pl:'tak',ro:'da',sr:'да',hr:'da',da:'ja',no:'ja',sv:'ja',is:'já',cs:'ano',tr:'evet',ru:'да',ar:'نعم',hi:'हाँ',zh:'好的',ja:'はい'};
for (const [lang, word] of Object.entries(yes)) {
 if(localAwenaQuestion(word,lang)!=='oui') throw Error(lang);
 if(localAwenaQuestion(awenaLocalDetailLabel(lang),lang)!=='plus de détails') throw Error(`detail ${lang}`);
 if(localAwenaQuestion('play T20',lang)!==undefined) throw Error(`gameplay ${lang}`);
 for(const token of ['MSS-REGLES-DETAIL:cricket','MSS-GUIDE-DETAIL:nas','MSS-TRAINING-DETAIL:exercise:clock']) if(!isAwenaInternalPrompt(token)||localAwenaQuestion(token,lang)!==token) throw Error(token);
}
const modes=dartsGameRegistry.filter(mode=>mode.ready);
const rows=modes.map(mode=>({id:mode.id,label:mode.label,coverage:awenaRulesCoverage(mode)}));
if(new Set(modes.map(mode=>mode.id)).size!==modes.length) throw Error('Duplicate READY mode IDs');
console.table(rows);
console.log('Summary-only:', rows.filter(row=>row.coverage==='summary-only').map(row=>row.id));
// Set MSS_AWENA_STRICT=1 in CI to reject summary-only entries.
if(process.env.MSS_AWENA_STRICT==='1'&&rows.some(row=>row.coverage==='summary-only')) throw Error('AWENA rules coverage incomplete');
