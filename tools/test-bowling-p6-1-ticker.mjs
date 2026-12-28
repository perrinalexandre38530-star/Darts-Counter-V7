import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
for(const p of ['bowling/BowlingQuick.tsx','precisionSports/PrecisionSportPage.tsx','bowling/BowlingTenpinPlay.tsx','bowling/BowlingTenpinReport.tsx']){
 const s=read('src/pages/'+p);for(const l of ['fr','en'])assert(s.includes('ticker_bowling_classic_'+l+'.webp'),p);assert(!s.includes('ticker_bowling_sport_'),p);
}
const css=read('src/pages/bowling/bowlingQuick.css');assert(css.includes('position:absolute!important;top:50%'));assert(css.includes('right:8px!important;left:auto!important'));
console.log('PASS: classic ticker across all four screens; scoped header overlay contract');
