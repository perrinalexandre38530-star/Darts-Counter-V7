// Run after deploying both frontend and Cloudflare Functions. No API credentials required.
const origin=process.argv[2]||'https://multisports-scoring.pages.dev';
const sports=['darts','petanque','pingpong','babyfoot','molkky','foot','esports','tossit','dicegame','running','fit'];
let missing=0,errors=0;
for(const sport of sports){
 try{
  const url=new URL(`/api/sports-live/${sport}/overview`,origin);url.search=new URLSearchParams({phase:'fast',lang:'fr',v:'282'});
  const res=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(45000)});
  if(!res.ok)throw Error(`HTTP ${res.status}`);
  const body=await res.json();if(body.sport!==sport||!Array.isArray(body.results)||!Array.isArray(body.scoreDiagnostics))throw Error('Réponse non V282 ou sport incorrect');
  const scores=body.results.filter(r=>[r.winner?.score,r.loser?.score].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0));
  console.log(`\n${sport.toUpperCase()} : ${scores.length} scores complets · ${body.live?.length||0} directs`);
  for(const d of body.scoreDiagnostics)console.log(`  ${d.id}: ${d.state} (${d.count}) — ${d.detail}`);
  if(!scores.length)missing++;
 }catch(e){errors++;console.error(`\n${sport.toUpperCase()} : ÉCHEC — ${e.message}`);}
}
console.log(`\n${sports.length-missing-errors}/${sports.length} sports avec scores ; ${missing} sans score ; ${errors} erreurs.`);
if(missing||errors)process.exitCode=1;
