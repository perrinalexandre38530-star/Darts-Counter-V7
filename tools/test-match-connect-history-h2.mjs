import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {parseHistoryBundle,historyReportComplete} from '../src/lib/matchConnect/historyBridge.ts';
const card=['28.03.2026 19:55','FINISHED','X01 (301, Straight Out, First to 1 Set 1 Leg)','1.','A','Sets:','1','Legs:','0','0','2.','B','Sets:','0','Legs:','0','26'];
const next=['28.03.2026 20:03',...card.slice(1)];
const table=(cols,a,b)=>['Joueurs',...cols,'1.','A',...a,'2.','B',...b];
const top=[['Statistiques'],card,table(['Legs','Legs Won','Legs Win %'],['1','1','100,00%'],['1','0','0,00%']),table(['Flèches','Double %','Triple %'],['26','0,00%','11,54%'],['27','0,00%','3,70%']),table(['Moyenne ∅','Première-9 ∅','Points Max'],['34,73','33,33','63'],['30,56','27,33','67'])];
const bottom=[table(['60+','100+','140+','180'],['1','0','0','0'],['1','0','0','0']),table(['Max Checkout','Min Darts','Checkout %'],['16','26','50,00%'],['0','0','0,00%'])];
const bundle={schema:'mss.history.bridge.v1',package:'com.gamelikeapps.dartsAssistant',history:[card,next],details:[{card,pages:[top,bottom]}]};
let r=parseHistoryBundle(bundle);assert.equal(r.matches.length,2);assert(historyReportComplete(r.matches[0]));assert(!historyReportComplete(r.matches[1]));assert.equal(r.matches[0].players[0].stats.checkoutPct,50);assert.equal(r.matches[1].players[0].stats.checkoutPct,undefined);
r=parseHistoryBundle({...bundle,details:[{card,pages:[top]}]});assert(!historyReportComplete(r.matches[0]));assert.equal(r.matches[0].players[0].stats.avg3,34.73);
const wrong=[...card];wrong[4]='C';r=parseHistoryBundle({...bundle,details:[{card,pages:[[wrong,...top.filter(g=>g!==card)],bottom]}]});assert.equal(r.matches[0].detail,false);
// Bounded 100 report / 2,000 summary transport; same minute is not fabricated as a distinct source ID.
const large=Array.from({length:2000},(_,i)=>{const a=[...card];a[0]=new Date(Date.UTC(2026,0,1,0,i)).toISOString().replace(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}).*/, '$3.$2.$1 $4');return a;});
r=parseHistoryBundle({...bundle,history:large,details:[]});assert.equal(r.matches.length,2000);
const service=read('android/app/src/debug/java/com/multisportsscoring/app/HistoryBridgeService.java','utf8');const plugin=read('android/app/src/debug/java/com/multisportsscoring/app/HistoryBridgePlugin.java','utf8');
assert(service.includes('signature(a).equals(signature(chosen))'));assert(service.includes('tries>=2'));assert(service.includes('attempted.add(key)'));assert(service.includes('checkpoint();if(checkpointBytes>=SOFT_CHECKPOINT_BYTES)'));assert(service.includes('returnHistory(s)'));assert(service.includes('AtomicFile'));assert(service.includes('MAX_MATCHES=100, MAX_SUMMARIES=2000'));assert(service.includes('ACTION_SCROLL_BACKWARD'));assert(plugin.includes('s.owns(call.getString("scope",""))'));assert(!service.includes('dispatchGesture'));
if(process.argv[2]){const real=parseHistoryBundle(JSON.parse(read(process.argv[2],'utf8')));assert.equal(real.matches.length,2);const m=real.matches.find(m=>m.players[0].name==='Alex');assert(m?.detail);assert.equal(m.date,'28.03.2026 19:55');assert.equal(m.players[0].stats.avg3,34.73);assert(!historyReportComplete(m));console.log('Real Android XML: 2 matches, Alex–Sam details retained.');}
console.log('H2: complete vs partial, wrong report rejection, large summary batch, native safety contracts (static) OK.');
