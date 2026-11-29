import {publishCoach, answerCoach, cricketCoach, killerCoach} from '../src/awena/AwenaCoachP15';
function check(v:unknown){if(!v)throw new Error('assertion failed');}
const c={route:'cricket',sport:'darts'};
const stop=publishCoach({route:'cricket',mode:'cricket',...cricketCoach(42,3,7,false)});
check(answerCoach('Mon score ?',c)?.text.includes('42'));
check(answerCoach('Que viser ?',c)?.text.includes('encore ouverts'));
check(!answerCoach('Règles du X01',c));
check(!answerCoach('Que viser ?', {route:'killer_play'}));
check(!answerCoach('Que viser ?', {...c,sport:'petanque'}));
const stop2=publishCoach({route:'killer_play',mode:'killer',...killerCoach(17,2,'ACTIVE',1,false)});
stop();
check(answerCoach('Que viser ?', {route:'killer_play'})?.text.includes('boucliers'));
stop2();
check(!answerCoach('Que viser ?', {route:'killer_play'}));
check(killerCoach(0,0,'SELECT',1,true).advice.includes('attribution'));
check(cricketCoach(0,7,7,false).advice.includes('ne garantit pas'));
console.log('9 assertions OK');
