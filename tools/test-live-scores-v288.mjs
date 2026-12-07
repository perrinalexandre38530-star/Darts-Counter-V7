import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const base=resolve(import.meta.dirname,'..'),dir=await mkdtemp(resolve(tmpdir(),'live-v288-'));
const seen=new Set();
async function compile(file){
  const src=resolve(base,file); const out=resolve(dir,file.replace(/\.tsx?$/,'.mjs'));
  if(seen.has(src))return out;seen.add(src);
  const result=ts.transpileModule(await readFile(src,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});
  assert.equal(result.diagnostics?.length||0,0,file);
  let code=result.outputText;
  for(const m of [...code.matchAll(/from\s+['"](\.[^'"]+)['"]/g)]){
    const dep=resolve(dirname(src),m[1]+'.ts').slice(base.length+1);
    const built=await compile(dep);code=code.replace(m[0],`from '${pathToFileURL(built).href}'`);
  }
  await mkdir(dirname(out),{recursive:true});await writeFile(out,code);return out;
}
try {
 const {belongsToSport,scopeSportPayload}=await import(pathToFileURL(await compile('src/sportsLive/sportIsolation.ts')).href);
 const {onRequestGet}=await import(pathToFileURL(await compile('functions/api/sports-live/[[path]].ts')).href);
 const {liveEndpoint}=await import(pathToFileURL(await compile('src/sportsLive/liveEndpoint.ts')).href);
 const {openFootballRows,openDotaRows,sportsDbRows,collectOpenFootballHistory}=await import(pathToFileURL(await compile('src/sportsLive/publicScoreProviders.ts')).href);
 assert.equal(liveEndpoint('/api/test',{hostname:'localhost',protocol:'https:'}),'https://multisports-scoring.pages.dev/api/test');
 assert.equal(liveEndpoint('/api/test',{hostname:'example.org',protocol:'https:'}),'/api/test');
 const date=new Date(Date.now()-86400000).toISOString().slice(0,10);
 const file={name:'League test',matches:[{date,team1:'A',team2:'B',score:{ft:[0,0]}},{date,team1:'C',team2:'D',score:[2,1]},{date,team1:'E',team2:'F',score:{ht:[1,0]}},{date,team1:'G',team2:'H',score:[null,0]}]};
 const dota=[{match_id:1234,radiant_name:'A',dire_name:'B',league_name:'Test',radiant_score:10,dire_score:20,radiant_win:true,start_time:Math.floor(Date.now()/1000)-5000,duration:1800}];
 assert.equal(openFootballRows(file,'fr.1','FR','2026-27').length,2);
 assert.equal(openDotaRows(dota)[0].winner.name,'A');
 assert.equal(sportsDbRows({events:[null,{strSport:'Soccer',strHomeTeam:'A',strAwayTeam:'B',strLeague:'L',dateEvent:date,idEvent:'1',intHomeScore:'0',intAwayScore:'0',strStatus:'Match Finished'}]},'Soccer').length,1);
 globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
 const sports=['darts','petanque','pingpong','babyfoot','molkky','foot','running','fit','esports','tossit','dicegame'];
 const feed=(sport)=>({sport,competition:'Championnat test',country:'FR',season:'2026',sourceName:'Federation test',sourceUrl:'https://example.org/results',competitionMeta:{level:'amateur',family:'regional',regionLabel:'Isère',tier:'District'},tables:[],bracket:[],matches:[{id:'m1',status:'finished',scoreA:3,scoreB:0,startsAt:date,participantA:'Club A',participantB:'Club B',stage:'Finale'},{id:'m2',status:'finished',scoreA:null,scoreB:0,startsAt:date,participantA:'Club C',participantB:'Club D'}],updatedAt:new Date().toISOString()});
 globalThis.fetch=async (input,init)=>{const u=new URL(String(input));if(u.hostname==='raw.githubusercontent.com')return Response.json(file);if(u.hostname==='api.opendota.com')return Response.json(dota);if(u.hostname==='relay.example'){assert.equal(new Headers(init.headers).get('authorization'),'Bearer test');const sport=u.searchParams.get('sport');return Response.json({sport,competitions:[feed(sport),feed('invalid')]});}return new Response('',{status:503});};
 async function request(sport,env={},action='overview',query='phase=fast') {const res=await onRequestGet({params:{path:[sport,action]},env,waitUntil:()=>{},request:new Request(`https://example.test/api/sports-live/${sport}/${action}?${query}&lang=fr&v=288`)});assert.equal(res.status,200,`${sport}/${action}`);return res.json();}
 const foot=await request('foot');assert(foot.results.some(r=>r.winner.score===0&&r.loser.score===0));assert.equal(foot.results.length,18);assert(foot.scoreDiagnostics.some(d=>d.id==='OpenFootball'&&d.count===18));
 const defaultFoot=await request('foot',{},'overview','');assert.equal(defaultFoot.results.length,18);
 const fullFoot=await request('foot',{},'overview','phase=full');assert.equal(fullFoot.results.length,18);
 const health=await request('foot',{FOOTBALL_DATA_API_KEY:'secret-not-for-client'},'health','');
 assert.equal(health.revision,288);assert.equal(health.configured.footballData,true);assert(!JSON.stringify(health).includes('secret-not-for-client'));
 const oldCache=globalThis.caches;globalThis.caches={default:{match:async()=>{throw Error('cache failed')},put:async()=>{throw Error('cache failed')}}};
 assert.equal((await request('foot')).results.length,18);globalThis.caches=oldCache;
 const historicalGet=async (url)=>Response.json({name:'League history',matches:[{date:url.includes('2024-25')?'2024-09-10':'2025-03-10',team1:'History A',team2:'History B',score:[0,0]}]});
 const h1=await collectOpenFootballHistory({year:'2025',country:'FR',source:''},'',historicalGet);
 assert.equal(h1.results.length,2);assert.equal(h1.nextCursor,'of:2025:previous');
 const h2=await collectOpenFootballHistory({year:'2025',country:'FR',source:''},h1.nextCursor,historicalGet);
 assert.equal(h2.results.length,2);assert.equal(h2.nextCursor,null);
 const historyFetch=globalThis.fetch;
 globalThis.fetch=async (input,init)=>{const u=new URL(String(input));if(u.hostname==='raw.githubusercontent.com')return Response.json({name:'League history',matches:[{date:u.pathname.includes('2024-25')?'2025-03-10':'2025-10-10',team1:'History A',team2:'History B',score:[0,0]}]});return historyFetch(input,init);};
 const firstHistory=await request('foot',{},'results-search','year=2025&country=FR&source=OpenFootball');
 assert.equal(firstHistory.results.length,2);assert.equal(firstHistory.nextProviderCursor,'of:2025:previous');
 const nextHistory=await request('foot',{},'results-search','year=2025&country=FR&source=OpenFootball&cursor=of%3A2025%3Aprevious&skipLegacy=1&skipManaged=1');
 assert.equal(nextHistory.results.length,2);assert.equal(nextHistory.nextProviderCursor,null);
 globalThis.fetch=historyFetch;
 const es=await request('esports');assert(es.results.some(r=>r.sourceName==='OpenDota'));
 const search=await request('foot',{},'results-search','offset=0');assert(search.results.length>0);
 const env={LIVE_MULTISPORT_FEED_URL:'https://relay.example/results',LIVE_MULTISPORT_FEED_TOKEN:'test',LIVE_MULTISPORT_FEED_SPORTS:sports.join(',')};
 for(const sport of sports){const response=await request(sport,env);assert.equal(response.sport,sport);assert.equal(response.results.filter(r=>r.sourceName==='Federation test').length,1,sport);assert(!JSON.stringify(response).includes('Bearer test'));assert(response.scoreDiagnostics.some(d=>d.id==='Relais fédérations/partenaires'&&d.count===1),sport); const standard=await request(sport,env,'overview','');assert.equal(standard.results.filter(r=>r.sourceName==='Federation test').length,1,sport);const amateur=await request(sport,env,'results-search','source=Federation%20test&level=amateur');assert(amateur.results.some(r=>r.sourceName==='Federation test'&&r.competitionMeta.level==='amateur'&&r.competitionMeta.regionLabel==='Isère'),sport);}
 const beforeMulti=globalThis.fetch;
 globalThis.fetch=async (input,init)=>{const u=new URL(String(input));if(u.hostname==='bad.example')return new Response('',{status:503});if(u.hostname==='one.example'||u.hostname==='two.example'){assert.equal(new Headers(init.headers).get('authorization'),`Bearer ${u.hostname}`);return Response.json({sport:'molkky',competitions:[feed('molkky')]});}return beforeMulti(input,init);};
 const relayEnv={LIVE_MULTISPORT_FEEDS_JSON:JSON.stringify(['one','bad','two'].map(id=>({id,sport:'molkky',url:`https://${id}.example/feed`,token:`${id}.example`})))};
 const multiple=await request('molkky',relayEnv);assert.equal(multiple.results.length,2);assert.equal(new Set(multiple.results.map(r=>r.id)).size,2);assert(multiple.scoreDiagnostics.some(d=>d.id==='bad'&&d.state==='unavailable'));assert(multiple.scoreDiagnostics.some(d=>d.id==='one'&&d.count===1));assert(!JSON.stringify(multiple).includes('one.example'));
 assert.equal((await request('molkky',relayEnv,'health','')).configured.relayCount,3);
 assert.equal((await request('babyfoot',relayEnv,'health','')).configured.relayCount,0);
 const fixtureModel=await import(pathToFileURL(await compile('src/sportsLive/fixtureIdentity.ts')).href);
 assert.equal(fixtureModel.withoutFinishedFixtures([{id:multiple.results[0].id}],multiple.results).length,0);
 let ttCalls=0;
 const oldFetch=globalThis.fetch;
 const ttRow=(id,extra={})=>({id,date,event:{id:'ev_TT001',name:'Test TT'},sides:[{side:'b',name:'B',players:[{id:'pl_b'}]},{side:'a',name:'A',players:[{id:'pl_a'}]}],score:{a:0,b:3},winner:'b',status:'finished',...extra});
 globalThis.fetch=async (input,init)=>{const u=new URL(String(input));if(u.hostname!=='api.tabletennisapi.com')return oldFetch(input,init);ttCalls++;assert.equal(new Headers(init.headers).get('authorization'),'Bearer test');const page=Number(u.searchParams.get('page')||1);if(u.pathname.endsWith('/usage'))return Response.json({data:{plan:{key:'free'}}});if(u.pathname.endsWith('/results/yesterday')){if(page===2)return Response.json({data:[ttRow('tt-last'),ttRow('tt-bad',{score:{a:null,b:3}}),ttRow('tt-unconfirmed',{status:'unconfirmed'})],meta:{total_pages:2,page:2}});return Response.json({data:Array.from({length:50},(_,i)=>ttRow(`mt_test_${i}`)),meta:{total_pages:2,next_page:2,next_cursor:'unused'}});}if(u.pathname.endsWith('/matches'))return Response.json({data:[]});return new Response('',{status:503});};
 const tt=await request('pingpong',{TABLE_TENNIS_API_KEY:'test'});assert.equal(tt.results.filter(r=>r.sourceName==="Table Tennis API").length,51);const winner=tt.results.find(r=>r.id==='tt-last');assert.equal(winner.winner.name,'B');assert.equal(winner.winner.id,'pl_b');assert.equal(winner.winner.score,3);assert.equal(winner.loser.score,0);
 assert.equal(fixtureModel.withoutFinishedFixtures([{id:'tt-last',sourceName:'Table Tennis API'}],tt.results).length,0);
 await request('pingpong',{TABLE_TENNIS_API_KEY:'test'});assert.equal(ttCalls,4);
 const specialist=await import(pathToFileURL(await compile('src/sportsLive/specialistCompetitionMatches.ts')).href);
 const matches=specialist.projectTableTennisCompetitionMatches({data:[ttRow('tt-last')]},'ev_TT001','Test TT',null).matches;
 assert.equal(matches[0].participantA,'A');assert.equal(matches[0].scoreA,0);assert.equal(matches[0].participantB,'B');assert.equal(matches[0].scoreB,3);

 const {sourceMatches,sourceResultsKey}=await import(pathToFileURL(await compile('src/sportsLive/sourceResultsKey.ts')).href);
 const {isEditorialRecord}=await import(pathToFileURL(await compile('src/sportsLive/liveDataQuality.ts')).href);
 assert(sourceMatches('DartConnect TV','DCTV'));assert(!sourceMatches('OpenFootball','PDC'));assert.equal(sourceResultsKey({id:'dartconnect',shortName:'DCTV',name:'DartConnect TV'}),'DartConnect');assert(isEditorialRecord({id:'pdc-result-1-article'}));
 const {collectPublicScores}=await import(pathToFileURL(await compile('src/sportsLive/publicScoreProviders.ts')).href);assert((await collectPublicScores('foot',{},async()=>Response.json(file),Date.now(),25)).results.length>0);
 const previousFetch=globalThis.fetch;
 globalThis.fetch=async (input,init)=>{const u=new URL(String(input));if(u.hostname==='modussuperseries.com'&&u.pathname==='/results')return new Response('<div>Match 1</div><div>4 Player Alpha</div><div>2 Player Beta</div>');return previousFetch(input,init);};
 const nativeSource=await request('darts',{},'results-search','source=MODUS');assert(nativeSource.results.some(r=>r.sourceName==='MODUS'&&r.winner.score===4&&r.loser.score===2));assert(nativeSource.results.every(r=>r.sourceName==='MODUS'));
 globalThis.fetch=previousFetch;
 const soccer={id:'foreign',competition:'Ligue 1',sourceName:'OpenFootball',winner:{name:'A',score:2},loser:{name:'B',score:0}};
 const boule={id:'boule',competition:'Championnat de pétanque',sourceName:'FFPJP',winner:{name:'A',score:13},loser:{name:'B',score:4}};
 assert.equal(belongsToSport(soccer,'petanque'),false);assert.equal(belongsToSport(soccer,'foot'),true);
 assert.equal(belongsToSport(boule,'foot'),false);assert.equal(belongsToSport(boule,'petanque'),true);
 assert.equal(belongsToSport({...boule,sport:'foot'},'petanque'),false);
 assert.equal(belongsToSport({title:'Arsenal remporte la Premier League'},'petanque',true),false);
 assert.equal(belongsToSport({title:'Football ce week-end'},'babyfoot',true),false);
 assert.equal(belongsToSport({title:'Table football championship',sourceName:'ITSF'},'babyfoot',true),true);
 assert.equal(belongsToSport({title:'Un article général sans discipline'},'petanque',true),false);
 assert.deepEqual(scopeSportPayload({results:[soccer,boule],news:[{title:'La Ligue 1'},{title:'Pétanque mondiale'}]},'petanque').results,[boule]);
 assert.equal(scopeSportPayload({news:[{title:'La Ligue 1'},{title:'Pétanque mondiale'}]},'petanque').news.length,1);
 assert.equal((await request('foot')).engineRevision,288);
 const invalid=await onRequestGet({params:{path:['unknown','health']},env:{},request:new Request('https://example.test/api/sports-live/unknown/health')});assert.equal(invalid.status,400);
 // Wrong-sport competition content inside an otherwise correctly scoped relay must be excluded.
 const original=globalThis.fetch;globalThis.fetch=async (input,init)=>{const u=new URL(String(input));if(u.hostname==='wrong.example'){const wrong=feed('petanque');wrong.competition='Ligue 1';wrong.sourceName='OpenFootball';return Response.json({sport:'petanque',competitions:[wrong]});}return original(input,init);};
 const bad=await request('petanque',{LIVE_MULTISPORT_FEED_URL:'https://wrong.example/results',LIVE_MULTISPORT_FEED_TOKEN:'test',LIVE_MULTISPORT_FEED_SPORTS:'petanque'});assert.equal(bad.results.filter(r=>!r.verifiedArchiveOn).length,0);globalThis.fetch=original;
 const {collectTournamentScores}=await import(pathToFileURL(await compile('src/sportsLive/tournamentScoreProviders.ts')).href);
 const now=Date.now(),start=Math.floor((now-86400000)/1000),finished=new Date(start*1000).toISOString();
 const tour={tdid:'t_test_001',kind:'darts',title:'Club Division 5',lgid:'lg_test',t_date:0};
 const statsData=[{name:'Club A',pid:'p1',tpid:'a',winLegs:3,allScore:1503,allDarts:75},{name:'Club B',pid:'p2',tpid:'b',winLegs:0}];
 const individual={mid:'mid_1',tdid:tour.tdid,startTime:start,endMatch:1,match_type:'01',currentSet:0,statsData};
 const last={...individual,mid:'mid_last',scid:'scid_1',endSchedule:1,currentSet:6};
 const partial={...last,mid:'mid_partial',endSchedule:0,currentSet:2};
 const category={id:'cat_1',eventId:'ev_1',discipline:'MS',ageCategoryCode:'OPEN'};
 const pongEvent={id:'ev_1',slug:'club-open',name:'Club Open',startDate:finished.slice(0,10)};
 const pongMatch={id:'pong_1',matchKind:'tournament',status:'completed',completedAt:finished,homeId:'h',awayId:'a',homeName:'A',awayName:'B',winnerId:'h',gamesWon:{home:3,away:0}};
 const originalTournamentFetch=globalThis.fetch;
 let dateFilterChecked=false;
 globalThis.fetch=async (input,init)=>{
  const u=new URL(String(input));
  if(u.hostname==='api.n01darts.com'){
   assert.equal(new Headers(init.headers).get('authorization'),null);
   if(u.pathname.endsWith('/tournament/list')){assert(!u.searchParams.has('t_date__gte'));return Response.json({result:0,list:u.searchParams.get('skip')==='4'?[]:[tour,{...tour,tdid:'other',kind:'chess'},{...tour,tdid:'other2',kind:'chess'},{...tour,tdid:'other3',kind:'chess'}]});}
   if(u.pathname.endsWith('/match/list')){assert.equal(u.searchParams.get('tdid'),tour.tdid);if(u.searchParams.has('startTime__gte'))dateFilterChecked=true;return Response.json({result:0,list:[individual,last,partial,{...individual,mid:'incomplete',endMatch:0},{...individual,mid:'wrong',tdid:'foreign'},{...individual,mid:'bad',statsData:[statsData[0],{...statsData[1],winLegs:null}]}]});}
   if(u.pathname.endsWith('/match/live')){assert.equal(u.searchParams.get('mid'),'mid_last');return Response.json({result:0,tdid:tour.tdid,mid:last.mid,scid:last.scid,startTime:start,end_match:1,end_schedule:1,sets:[2,5],players:[{name:'Club A',tpid:'a'},{name:'Club B',tpid:'b'}],format:{schedule:1}});}
  }
  if(u.hostname==='www.pongiq.app'){
   assert.equal(new Headers(init.headers).get('authorization'),null);
   if(u.pathname==='/api/v1/events')return Response.json({data:{events:[pongEvent]}});
   if(u.pathname==='/api/v1/events/club-open')return Response.json({data:{event:pongEvent,categories:[category]}});
   if(u.pathname==='/api/v1/subevents/cat_1/matches')return Response.json({data:{subevent:category,matches:[pongMatch,{...pongMatch,id:'bad',winnerId:'a'},{...pongMatch,id:'pending',status:'live'}]}});
  }
  if(u.hostname==='api.tournament.io'){
   const [, , , , t, ,mid]=u.pathname.split('/');const sport=t.replace('t_','');assert.equal(new Headers(init.headers).get('authorization'),`Bearer key-${sport}`);
   return Response.json({id:mid,state:'played',endTime:finished,entries:[{id:'p1',name:'A'},{id:'p2',name:'B'}],displayScore:[13,0],roundName:'Finale'});
  }
  return originalTournamentFetch(input,init);
 };
 const n01=await request('darts',{},'results-search',`source=n01&year=${finished.slice(0,4)}`);
 assert.equal(n01.results.length,2);assert(dateFilterChecked);assert.equal(n01.nextProviderCursor,'n01:4:0');assert(n01.results.every(r=>r.sourceName==='n01'&&belongsToSport(r,'darts')&&!belongsToSport(r,'babyfoot')));
 assert.equal(n01.results.find(r=>r.id==='n01-mid_1').loser.score,0);assert.equal(n01.results.find(r=>r.id==='n01-group-scid_1').winner.score,5);assert.equal(n01.results.find(r=>r.id==='n01-group-scid_1').loser.score,2);
 const nextN01=await request('darts',{},'results-search','source=n01&cursor=n01%3A4%3A0&skipLegacy=1&skipManaged=1');assert.equal(nextN01.results.length,0);assert.equal(nextN01.nextProviderCursor,null);
 const pong=await request('pingpong',{},'results-search','source=PongIQ');assert.equal(pong.results.length,1);assert.equal(pong.results[0].winner.score,3);assert.equal(pong.results[0].sourceName,'PongIQ');assert(!belongsToSport(pong.results[0],'darts'));
 const mapped={darts:'darts',petanque:'petanque',babyfoot:'table_soccer',pingpong:'table_tennis'};
 const tioEnv={TOURNAMENT_APP_TARGETS_JSON:JSON.stringify(Object.entries(mapped).map(([sport,providerSport])=>({sport,providerSport,tournamentId:`t_${sport}`,matchIds:['match_1'],competition:'Club tournoi',competitionMeta:{level:'amateur',countryCode:'FR'}}))),...Object.fromEntries(Object.keys(mapped).map(s=>[`TOURNAMENT_APP_${s.toUpperCase()}_KEY`,`key-${s}`]))};
 for(const sport of Object.keys(mapped)){
  const res=await request(sport,tioEnv,'results-search','source=Tournament.app&level=amateur');assert.equal(res.results.length,1,sport);assert.equal(res.results[0].winner.score,13);assert.equal(res.results[0].loser.score,0);assert(res.results[0].id.startsWith(`tournamentapp-${sport}-`));assert(!JSON.stringify(res).includes(`key-${sport}`));assert.equal((await request(sport,tioEnv,'health','')).configured.tournamentApp,true);
 }
 assert.equal((await request('foot',tioEnv,'health','')).configured.tournamentApp,false);
 globalThis.fetch=originalTournamentFetch;
 {
 const {verifiedPublishedScores,mergePublishedScores}=await import(pathToFileURL(await compile('src/sportsLive/publishedScoresV288.ts')).href);
 const {pdcScoreSheet,cdamScoreSheet}=await import(pathToFileURL(await compile('src/sportsLive/publishedCollectorsV288.ts')).href);
 const {selectScoreRows,scoreCategory}=await import(pathToFileURL(await compile('src/sportsLive/scoreDisplayModelV288.ts')).href);
 const now=Date.parse('2026-12-07T20:00:00Z');
 const counts=Object.fromEntries(['darts','petanque','pingpong'].map(s=>[s,verifiedPublishedScores(s,{},now).length]));
 assert.deepEqual(counts,{darts:35,petanque:27,pingpong:13});
 for(const sport of ['darts','petanque','pingpong']){const rows=verifiedPublishedScores(sport,{},now);assert(rows.every(r=>belongsToSport(r,sport)&&r.verifiedArchiveOn==='2026-12-07'));assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);assert.equal(mergePublishedScores(sport,rows,rows).length,rows.length);const response=await request(sport);assert(response.results.some(r=>r.verifiedArchiveOn),sport);}
 assert.equal(verifiedPublishedScores('petanque',{level:'amateur'},now).length,12);
 const pdc=verifiedPublishedScores('darts',{source:'PDC'},now);assert(pdc.some(r=>r.winner.name==='Martin Schindler'&&r.loser.name==='Kevin Doets'&&r.winner.score===11&&r.loser.score===8));
 const pdcUrl='https://store.pdc.tv/news/2026/november/29/test/';
 const sheet='<h1>Headline 8-7</h1><p><strong>Click here for match stats &amp; results.</strong></p><p><strong>2026 Ladbrokes Players Championship Finals<br/></strong><strong>Sunday November 29<br/>Afternoon Session<br/>Quarter-Finals<br/></strong>Martin Schindler 10-7 Niels Zonneveld<br/>Tommy Morris 10-6 Stephen Bunting</p><p><strong>Final<br/></strong>Martin Schindler 11-8 Kevin Doets</p><p><strong>Monday November 30<br/>Final<br/></strong>Person One v Person Two</p><h2>RELATED NEWS</h2><p>Player One 10-0 Player Two</p>';
 const parsed=pdcScoreSheet(sheet,pdcUrl,now);assert.equal(parsed.length,3);assert.equal(parsed[2].round,'Finale');assert(!parsed.some(r=>r.verifiedArchiveOn));assert.equal(pdcScoreSheet('<h1>Someone 10-3 Someone Else</h1>',pdcUrl,now).length,0);assert.equal(pdcScoreSheet(sheet,'https://evil.example/news/2026/november/29/test/',now).length,0);
 const header='<tr><th>#</th><th>Equipe</th><th>Joué</th>'+ '<th>Pts</th>'.repeat(7)+'</tr>';
 const table='<table>'+header+['Club A','Club B','Club C','Club D'].map((t,i)=>`<tr><td>${i+1}</td><td>${t}</td>${'<td>0</td>'.repeat(8)}</tr>`).join('')+'</table>';
 const local=cdamScoreSheet(table+'<table><tr><td>Club A</td><td>7 - 7</td><td>Club B</td></tr><tr><td>Club C</td><td>0 - 14</td><td>Club D</td></tr></table><table><tr><td>Club A</td><td>-</td><td>Club C</td></tr><tr><td>Club B</td><td>-</td><td>Club D</td></tr></table><p>Page modifiée le 29/10/2026</p>');assert.equal(local.length,2);assert(local.every(r=>r.playedOn===null&&r.competitionMeta.level==='grassroots'));assert(local.some(r=>r.winner.score===7&&r.loser.score===7));
 assert.equal(mergePublishedScores('darts',parsed,pdc).filter(r=>r.winner.name==='Martin Schindler'&&r.loser.name==='Kevin Doets').length,1);
 assert.equal(mergePublishedScores('darts',[{...parsed[0],id:'match-a'},{...parsed[0],id:'match-b'}]).length,2);
 const all=verifiedPublishedScores('petanque',{},now);assert.equal(selectScoreRows(all,'clubs').length,12);assert(selectScoreRows(all,'selection').slice(0,6).some(r=>scoreCategory(r)==='clubs'));assert.equal(selectScoreRows(all,'all').length,all.length);
 const localSearch=await request('petanque',{},'results-search','source=P%C3%A9tanqueLand&level=amateur&country=FR&year=2026');assert.equal(localSearch.results.filter(r=>r.verifiedArchiveOn).length,12);
 console.log('V288 archives:',counts,'; feuilles PDC/CDAM, filtrage et déduplication OK.');
 }
 console.log('V288 OK: n01 (individual + group + pagination), PongIQ, Tournament.app,  51 scores TT, order and IDs, quotas, multi-relay isolation, failure isolation and 11 sports on mocked feeds.');
} finally {await rm(dir,{recursive:true,force:true});}
