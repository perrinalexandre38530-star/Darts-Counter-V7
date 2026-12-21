import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createRequire} from 'node:module';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const require=createRequire(import.meta.url),ts=require('typescript');
const tmp=mkdtempSync(join(tmpdir(),'mss-h6-'));
try{
 for(const name of ['historyBridge','historyScanPlan'])writeFileSync(join(tmp,name+'.js'),ts.transpileModule(read('src/lib/matchConnect/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText);
 const {parseHistoryBundle,historyCardGroup}=require(join(tmp,'historyBridge.js'));
 const {historyScanPlan}=require(join(tmp,'historyScanPlan.js'));
 const {matches}=parseHistoryBundle(JSON.parse(read(process.argv[2],'utf8')));
 assert.equal(matches.length,2);
 const partial=matches.find(m=>m.detail);assert(partial);
 const opts={quick:false,enrich:true,reread:false};
 assert.equal(historyScanPlan(matches,opts).length,0);
 assert.deepEqual(historyScanPlan(matches,{...opts,enrich:false}),[historyCardGroup(partial)]);
 assert.equal(historyScanPlan([...matches,...matches],{...opts,quick:true}).length,2);
 assert.equal(historyScanPlan(matches,{...opts,quick:true,reread:true}).length,0);
 const all=['legsPlayed','legsWon','legsWinPct','darts','doubleHitPct','tripleHitPct','avg3','first9','bestVisit','visits60','visits100','visits140','visits180','checkoutPct','bestCheckout','fastestLeg'];
 const full={...partial,players:partial.players.map(p=>({...p,stats:Object.fromEntries(all.map(k=>[k,0]))}))};
 assert.deepEqual(historyScanPlan([full],opts),[historyCardGroup(full)]);
 const panel=read('src/components/matchConnect/HistoryBridgePanel.tsx','utf8');const java=read('android/app/src/debug/java/com/multisportsscoring/app/HistoryBridgeService.java','utf8');
 assert(panel.includes('!parsed.matches.length&&!parsed.ignored&&!s.failureCount&&!parsed.warnings.length'));assert(java.includes('++stalledScrolls>=3'));assert(java.includes('MAX_HISTORY_SCROLLS'));assert(java.includes('signature(a).equals(signature(chosen))'));
 console.log('H6: skip policy, report enrichment, reread, duplicate known IDs; empty batch and bounded retry source contracts OK.');
}finally{rmSync(tmp,{recursive:true,force:true});}
