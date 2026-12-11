const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname,'../src/pages/historyModeTicker.ts'),'utf8');
const compiled = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const mod = {exports:{}}; new Function('module','exports',compiled)(mod,mod.exports);
const names = ['x01','killer','killer_progressive_fr','cricket','cricket_tactics','cricket_cut_throat','shanghai','football','tossit_football_pitch_fr','five_lives','chase_fr','split_score_fr','halve_it','ptit_1','bastard','tour_horloge','territories_fr','babyfoot_2v2','petanque_3v3','pingpong_tournante','molkky_rapide','dice_yams','training_x01','51_by_5','challenge'];
const assets = Object.fromEntries(names.map(n=>[`../assets/tickers/ticker_${n}.webp`,n]));
const resolve = mod.exports.createHistoryModeTickerResolver(assets);
const cases = [
 [{kind:'x01',game:{mode:'x01'}},'darts','x01'], [{kind:'leg'},'darts','x01'], [{kind:'killer'},'darts','killer'], [{kind:'killer',game:{variantId:'progressive'}},'darts','killer_progressive_fr'], [{kind:'shanghai'},'darts','shanghai'], [{kind:'football'},'darts','football'], [{kind:'tossit',game:{mode:'football_pitch'}},'tossit','tossit_football_pitch_fr'], [{kind:'cricket',summary:{variantId:'cricket_tactics'}},'darts','cricket_tactics'], [{kind:'cricket',cutThroat:true},'darts','cricket_cut_throat'], [{kind:'cricket',variantId:'cricket_master'},'darts',null], [{kind:'cricket'},'darts','cricket'], [{kind:'ptit_hun'},'darts','ptit_1'], [{kind:'batard'},'darts','bastard'], [{kind:'clock'},'darts','tour_horloge'], [{kind:'departements'},'darts','territories_fr'], [{kind:'babyfoot',game:{mode:'2v2'}},'babyfoot','babyfoot_2v2'], [{kind:'babyfoot',game:{mode:'1v1'}},'babyfoot',null], [{kind:'petanque',game:{mode:'triplette'}},'petanque','petanque_3v3'], [{kind:'pingpong',game:{mode:'tournante'}},'pingpong','pingpong_tournante'], [{kind:'molkky',game:{mode:'fast'}},'molkky','molkky_rapide'], [{kind:'dicegame',game:{mode:'yams'}},'dicegame','dice_yams'], [{kind:'training_x01'},'darts','training_x01'], [{kind:'fifty_one_by_five'},'darts','51_by_5'], [{kind:'challenge',game:{mode:'solo'}},'darts','challenge'], [{kind:'not_a_game'},'darts',null], [{},'darts',null]
];
for(const [rec,sport,expected] of cases) assert.equal(resolve(rec,sport,'fr'),expected,JSON.stringify(rec));
assert.equal(resolve({kind:'five_lives'},'darts','fr','chase'),'chase_fr');
assert.equal(resolve({kind:'halve_it'},'darts','fr','split_score'),'split_score_fr');
assert.equal(resolve({kind:'steeplechase'},'darts','fr'),null);
assert.equal(mod.exports.createHistoryModeTickerResolver({'../assets/tickers/ticker_tossit_football_pitch.webp':'WRONG'})({kind:'football'},'darts','fr'),null);
console.log(`PASS ${cases.length+4} mode-ticker cases: exact matches, legacy aliases, variants, language, missing art, sport isolation.`);
