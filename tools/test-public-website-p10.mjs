import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {loadPublicCatalog} from './public-website-p10-catalog.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const pub=path.join(root,'public');
const base='https://multisports-scoring.pages.dev';
const read=route=>fs.readFile(path.join(pub,new URL(route,base).pathname,'index.html'),'utf8');
const cat=JSON.parse(await fs.readFile(path.join(pub,'seo/p9-catalog.json'),'utf8'));
const guides=JSON.parse(await fs.readFile(path.join(pub,'seo/darts-guides-v1.json'),'utf8'));
const {games,tossit}=await loadPublicCatalog(root);
const pairs=cat.enabled.map(s=>s.routes).concat(guides.guides.map(g=>g.urls),[{fr:'/fr/',en:'/en/'},{fr:'/fr/flechettes/modes/',en:'/en/darts/modes/'},{fr:'/fr/tossit/modes/',en:'/en/tossit/modes/'},{fr:'/fr/decouvrir/',en:'/en/discover/'}],['','rules/','academy/','statistics/','competitions/'].map(x=>({fr:'/fr/guides/'+x,en:'/en/guides/'+x})),['academy','bots','statistics','challenges','competitions','download','news','support'].map(x=>({fr:'/fr/univers/'+x+'/',en:'/en/univers/'+x+'/'})));
for(const pair of pairs){
 const fr=await read(pair.fr),en=await read(pair.en);
 for(const [l,html,other] of [['fr',fr,pair.en],['en',en,pair.fr]]){
  assert.ok(html.includes('/seo/p9.css'),pair[l]);
  assert.ok(html.includes('class="p10-disciplines"'),pair[l]);
  assert.ok(html.includes('class="p9-lang" href="'+new URL(other,base).pathname+'"'),pair[l]);
  assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1,pair[l]);
  if(html.includes('p10-legacy-guide'))assert.ok(html.includes('<!--P10_ORIGINAL_START-->')&&html.includes('<!--P10_ORIGINAL_END-->'));
 }
 // Main structural card and section counts must stay aligned across translated pages.
 for(const c of ['p9-sport','p9-feature','p10-game','p10-group','p10-sport-menu']) assert.equal((fr.match(new RegExp('class="'+c+'(?: |")','g'))||[]).length,(en.match(new RegExp('class="'+c+'(?: |")','g'))||[]).length,pair.fr+' '+c);
}
for(const [l,route] of [['fr','/fr/flechettes/modes/'],['en','/en/darts/modes/']]){
 const html=await read(route);
 assert.equal((html.match(/class="p10-game"/g)||[]).length,games.length);
 for(const game of games)assert.ok(html.includes('/#/welcome/darts/'+encodeURIComponent(game.id)+'?lang='+l),game.id);
 assert.equal((html.match(/class="p10-group"/g)||[]).length,7);
 const toss=await read('/'+l+'/tossit/modes/');
 assert.equal((toss.match(/class="p10-game"/g)||[]).length,tossit.length);
}
console.log('P10 PASS: '+pairs.length+' FR/EN route pairs, '+games.length+' Darts entries, '+tossit.length+' TOSSIT entries; '+games.filter(g=>!g.infoEN).length+' descriptions without pre-existing English translation.');
