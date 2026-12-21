import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {registerHooks} from 'node:module';
// Match Vite's extensionless TypeScript imports using Node's native type stripping.
registerHooks({resolve(specifier,context,next){
 try{return next(specifier,context);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',context);throw e;}
}});
const {parseHistoryBundle,historyCardGroup,historyReportComplete}=await import('../src/lib/matchConnect/historyBridge.ts');
const {historyScanRequest}=await import('../src/lib/matchConnect/historyScanPlan.ts');
const {bridgeProfileStats}=await import('../src/lib/matchConnect/historyProfileLinks.ts');
const {projectBridgePartitions}=await import('../src/lib/matchConnect/historyReadModel.ts');
const card=['28.03.2026 20:03','FINISHED','X01 (301, Straight Out, First to 1 Set 1 Leg)','1.','Sam','Sets:','1','Legs:','0','0','2.','Jo','Sets:','0','Legs:','0','29'];
const header=['20.12.2026 18:19',...card.slice(1)];
const table=(cols,a,b)=>['Joueurs',...cols,'1.','Sam',...a,'2.','Jo',...b];
const pages=[[['Statistiques'],header,table(['Legs','Legs Won','Legs Win %'],['1','1','100,00%'],['1','0','0,00%']),table(['Flèches','Double %','Triple %'],['26','3,85%','3,85%'],['24','0,00%','0,00%']),table(['Moyenne ∅','Première-9 ∅','Points Max'],['34,73','33,67','72'],['34,00','35,67','42'])],[table(['60+','100+','140+','180'],['1','0','0','0'],['0','0','0','0']),table(['Max Checkout','Min Darts','Checkout %'],['16','26','50,00%'],['0','0','0,00%'])]];
const history=[card,...Array.from({length:46},(_,i)=>['27.03.2026 19:'+String(i).padStart(2,'0'),...card.slice(1)])];
const bundle={schema:'mss.history.bridge.v1',package:'com.gamelikeapps.dartsAssistant',history,details:[]};
const express=parseHistoryBundle(bundle).matches;
assert.equal(express.length,47);assert(express.every(m=>!m.detail));
const plan=historyScanRequest(express);assert.equal(plan.known.length,47);assert.equal(plan.targets.length,0);
assert.deepEqual(historyScanRequest([...express,...express],[express[0],express[0]],10).targets,[card]);
assert.equal(historyScanRequest(express,[],1).limit,1);assert.throws(()=>historyScanRequest(express,[],2));
const full=parseHistoryBundle({...bundle,details:[{card,pages}]}).matches[0];
assert(historyReportComplete(full));assert.equal(full.date,card[0]);assert.equal(full.players[0].stats.avg3,34.73);
const data=projectBridgePartitions([{scope:'one',links:{Sam:'local-sam'},matches:express},{scope:'two',links:{Sam:'local-sam'},matches:[full]}]);
assert.equal(data.matches.length,47);
const totals=bridgeProfileStats(data.matches,data.links,'local-sam');
assert.equal(totals.played,47);assert.equal(totals.wins,47);assert.equal(totals.avgMatches,1);assert.equal(totals.reportedDarts,26);assert.equal(totals.avg3,34.73);assert.deepEqual(totals.sectorHits,{});
const native=read('android/app/src/debug/java/com/multisportsscoring/app/HistoryBridgeService.java','utf8');
assert(native.includes('attempted.containsAll(targets)'));assert(native.includes('if(!targets.isEmpty()&&!targets.contains(key))continue'));
assert(native.includes('if(known!=null&&targets.isEmpty())'));assert(native.includes('if(quick)attempted.add(a.toString())'));
assert(native.includes('attempted.add(d.getJSONArray("card").toString())'));assert(native.includes('previous.optBoolean("resumable")'));
assert(native.includes('pause("Scan en pause : application source quittée.'));assert(native.includes('!resumable&&phase.equals("detail")'));
assert(native.includes('!collectSectors&&HistoryFastTables.complete(detailPages,chosen)'));
const panel=read('src/components/matchConnect/HistoryBridgePanel.tsx','utf8');assert(panel.includes('[quick,setQuick]=React.useState(!initialTarget)'));assert(panel.includes('[sectors,setSectors]=React.useState(!!initialTarget?.sectors)'));assert(panel.includes('historyScanRequest(latest,chosen,limit)'));assert(panel.includes('Compléter ({targets.size})'));
console.log('H6.3 OK: 47-result fixture, new-only dedup, exact selected enrichment, partial-to-complete union, real Sam–Jo stats, separate profile totals, native checkpoint/target contracts (static).');
