import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript'),tmp=mkdtempSync(join(tmpdir(),'mss-h62-'));
try{
 for(const name of ['historyBridge','historyScanPlan','historyArchiveTransfer','historyProfileLinks','historyCloudModel','historyReadModel']){
  const r=ts.transpileModule(read('src/lib/matchConnect/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert.equal(r.diagnostics.filter(d=>d.category===1).length,0);writeFileSync(join(tmp,name+'.js'),r.outputText);
 }
 const {parseHistoryBundle,parseHistoryCard,historyCardGroup,playerSectorHits,historySectorComplete,mergeHistoryStats,SECTOR_KEYS,portableHistory}=require(join(tmp,'historyBridge.js'));
 const {parseBridgeArchive,makeBridgeArchive,hasBridgeEnrichment}=require(join(tmp,'historyArchiveTransfer.js'));
 const {historyScanPlan}=require(join(tmp,'historyScanPlan.js'));
 const {bridgeProfileStats}=require(join(tmp,'historyProfileLinks.js'));
 const {mergeCloudMatch,validateCloudPayload}=require(join(tmp,'historyCloudModel.js'));
 const card=['28.03.2026 19:55','FINISHED','X01 (301, Straight Out, First to 1 Set 1 Leg)','1.','Alex','Sets:','1','Legs:','0','0','2.','Roms','Sets:','0','Legs:','0','26','3.','Fanny','Sets:','0','Legs:','0','100'];
 const header=['20.12.2026 19:03',...card.slice(1)];
 const stats=['Joueurs','Flèches','Double %','Triple %','1.','Alex','26','0,00%','11,54%','2.','Roms','27','0,00%','3,70%','3.','Fanny','32','0,00%','0,00%'];
 const sectors=[{rank:1,player:'Alex',method:'chart-visual-v1',hits:{T20:1,T19:0}},{rank:2,player:'Roms',method:'chart-visual-v1',hits:{T5:1,T12:1}},{rank:3,player:'Fanny',method:'chart-visual-v1',hits:{'0':9,S7:5}}];
 const d={card,pages:[[['Statistiques'],header,stats]],sectors};const bundle={schema:'mss.history.bridge.v1',package:'com.gamelikeapps.dartsAssistant',history:[card],details:[d]};
 let r=parseHistoryBundle(bundle);assert.equal(r.matches.length,1);const m=r.matches[0];assert.equal(m.players.length,3);assert.equal(m.date,card[0]);assert.equal(m.detailDate,header[0]);assert.deepEqual(historyCardGroup(m),card);assert.deepEqual(playerSectorHits(m.players[0]),{T19:0,T20:1});assert.equal(m.players[0].stats['hits:T8'],undefined);assert.equal(m.players[2].stats['hits:0'],9);assert.equal(m.players[2].stats['hits:S7'],5);assert(!historySectorComplete(m));assert.equal(m.players[2].stats.darts,32);await assert.rejects(portableHistory(m),/duels/);
 assert.equal(parseHistoryCard([...card.slice(0,18),'Alex',...card.slice(19)]),null);assert.equal(parseHistoryCard(card.slice(0,-1)),null);assert.equal(parseHistoryCard([card[0],'IN PROGRESS',...card.slice(2)]),null);
 const wrong={...d,sectors:[{...sectors[0],player:'Fanny'}]};r=parseHistoryBundle({...bundle,details:[wrong]});assert.equal(r.matches[0].players[0].stats['hits:T20'],undefined);assert(r.warnings.length);
 r=parseHistoryBundle({...bundle,details:[{...d,sectors:[{...sectors[0],hits:{T20:100}}]}]});assert.equal(r.matches[0].players[0].stats['hits:T20'],undefined);
 r=parseHistoryBundle({...bundle,details:[{...d,sectors:[sectors[0],{...sectors[0],hits:{T20:2,T18:0}}]}]});assert.equal(r.matches[0].players[0].stats['hits:T20'],undefined);assert.equal(r.matches[0].players[0].stats['hits:T18'],0);
 assert.throws(()=>parseHistoryBundle({...bundle,details:[{...d,sectors:[{...sectors[0],hits:{T21:1}}]}]}));
 assert.throws(()=>parseHistoryBundle({...bundle,details:[{...d,sectors:[{...sectors[0],hits:{T20:.5}}]}]}));
 assert.deepEqual(parseBridgeArchive(makeBridgeArchive([m],{Alex:'profile'})).matches,[m]);assert.deepEqual(validateCloudPayload({kind:'match',match:m}).match,m);
 const base=parseHistoryCard(card);assert(hasBridgeEnrichment(m,base));const enriched=mergeCloudMatch(base,m).match;assert.deepEqual(enriched.players[2].stats,m.players[2].stats);assert.equal(mergeCloudMatch(m,base).match.players[0].stats['hits:T20'],1);
 assert.deepEqual(mergeHistoryStats({darts:5,'hits:S1':4},{'hits:S2':3}).stats,{darts:5,'hits:S1':4});
 const aggregate=bridgeProfileStats([m,m],{Fanny:'profile'},'profile');assert.equal(aggregate.played,1);assert.equal(aggregate.sectorReports,1);assert.equal(aggregate.sectorHits['0'],9);assert.equal(aggregate.sectorHits.S7,5);assert.equal(aggregate.sectorHits.S8,undefined);assert.equal(aggregate.sectorMatches.S7,1);
 const standard=['legsPlayed','legsWon','legsWinPct','darts','doubleHitPct','tripleHitPct','avg3','first9','bestVisit','visits60','visits100','visits140','visits180','checkoutPct','bestCheckout','fastestLeg'];
 const full={...m,players:m.players.map(p=>({...p,stats:Object.fromEntries(standard.map(k=>[k,0]))}))};assert.equal(historyScanPlan([full],{quick:false,enrich:true,reread:false,sectors:false}).length,1);assert.equal(historyScanPlan([full],{quick:false,enrich:true,reread:false,sectors:true}).length,0);
 const fullGraph={...full,players:full.players.map(p=>({...p,stats:{...p.stats,...Object.fromEntries(SECTOR_KEYS.map(k=>['hits:'+k,0]))}}))};assert(historySectorComplete(fullGraph));assert.equal(historyScanPlan([fullGraph],{quick:false,enrich:true,reread:false,sectors:true}).length,1);
 if(process.argv[2]){const real=parseHistoryBundle(JSON.parse(read(process.argv[2],'utf8')));assert.equal(real.matches.length,2);assert.equal(real.matches.find(m=>m.players[0].name==='Alex').players[0].stats.avg3,34.73);}
 const dir='android/app/src/debug/java/com/multisportsscoring/app/',native=read(dir+'HistoryBridgeService.java','utf8'),reader=read(dir+'HistorySectorReader.java','utf8'),plugin=read(dir+'HistoryBridgePlugin.java','utf8'),panel=read('src/components/matchConnect/HistoryBridgePanel.tsx','utf8');
 assert(native.includes('signature(a).equals(signature(chosen))'));assert(native.includes('allDirectTextVisible'));assert(reader.includes('takeScreenshotOfWindow(windowId'));assert(!reader.includes('takeScreenshot('));assert(reader.includes('region.contains'));assert(reader.includes('MAX_LEFT=12, MAX_RIGHT=14'));assert(reader.includes('guard.stillOnChart()'));assert(!reader.includes('FileOutputStream'));assert(!reader.includes('ACTION_CLICK'));assert(plugin.includes('getApplicationInfo(HistoryBridgeService.SOURCE'));assert(plugin.includes('getApplicationIcon(app)'));assert(!plugin.includes('getInstalledApplications'));assert(panel.includes('source.installed'));assert(panel.includes('Applications'));assert(panel.includes('window.confirm(\'Les impacts'));
 console.log('H6.2: multiplayer, graph provenance, zero vs unknown, conflicting totals, portable archive, cloud union, profile totals, incremental coverage, source detection and bounded native capture contracts OK.');
}finally{rmSync(tmp,{recursive:true,force:true});}
