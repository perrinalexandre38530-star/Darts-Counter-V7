import assert from 'node:assert/strict';
import {spiderHistoryRows,summarizeSpiderHistory} from '../src/stats/spiderHistory.ts';
const rec=(id,visits,success,extra={})=>({id,mode:'spider',status:'finished',payload:{config:{difficulty:'normal',outRule:'straight',bullRule:'split',participantMode:'players'},players:[{id:'p',visits,successVisits:success,score:400,spidersCleared:8,rounds:visits,win:true,...extra}],visits:[{playerId:'p',points:600,bonusClear:500}]}});
const a=rec('a',2,1),b=rec('b',8,7);b.payload.tied=true;
const rows=spiderHistoryRows([a,a,b,{...rec('c',1,1),status:'in_progress'}],'p');
const s=summarizeSpiderHistory(rows);assert.equal(s.games,2);assert.equal(s.successRate,80);assert.equal(s.wins,1);assert.equal(s.ties,1);assert.equal(s.fastestClear,2);assert.equal(s.bestVisit,100);assert.equal(spiderHistoryRows([a],'other').length,0);assert.equal(summarizeSpiderHistory([]).bestScore,null);console.log('SPIDER historical statistics OK');
