// Read-only production acceptance check, no provider credentials required.
const origin=process.argv[2]||'https://multisports-scoring.pages.dev';
const sports=['darts','petanque','pingpong','babyfoot','molkky','foot','esports','tossit','dicegame','running','fit'];
const get=async(sport,action,query='')=>{
 const u=new URL(`/api/sports-live/${sport}/${action}?${query}`,origin);
 const r=await fetch(u,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(45000)});
 if(!r.ok)throw Error(`HTTP ${r.status}`);
 if(!r.headers.get('content-type')?.includes('json'))throw Error('La réponse n’est pas JSON (Functions Cloudflare absentes ou mauvais routage)');
 return r.json();
};
let pass=0,empty=0,errors=0;
try{
 const h=await get('foot','health','v=284');
 if(h.revision!==284||h.service!=='mss-sports-live')throw Error('V284 non déployé');
 console.log('Cloudflare V284 détecté. Configuration (présence uniquement) :',h.configured);
}catch(e){console.error('ÉCHEC ROUTAGE/DÉPLOIEMENT :',e.message);process.exit(1);}
for(let i=0;i<sports.length;i+=3){
 await Promise.all(sports.slice(i,i+3).map(async sport=>{
 try{
  const b=await get(sport,'overview','lang=fr&v=284');
  if(b.sport!==sport||!Array.isArray(b.results)||!Array.isArray(b.scoreDiagnostics))throw Error('Contrat de résultats invalide');
  const scores=b.results.filter(r=>[r.winner?.score,r.loser?.score].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0));
  const recent=scores.filter(r=>Date.parse(r.playedOn)>Date.now()-7*86400000&&Date.parse(r.playedOn)<=Date.now()).length;
  const text=[`${sport.toUpperCase()} : ${scores.length} scores, ${recent} sur 7 jours`];
  for(const d of b.scoreDiagnostics)text.push(`  ${d.id}: ${d.state} (${d.count}) — ${d.detail}`);
  console.log(text.join('\n'));if(scores.length)pass++;else empty++;
 }catch(e){errors++;console.error(`${sport.toUpperCase()} : ÉCHEC — ${e.message}`);}
 }));
}
console.log(`${pass}/${sports.length} disciplines avec scores ; ${empty} vides ; ${errors} erreurs. Un score historique ne garantit pas un direct.`);
if(empty||errors)process.exitCode=1;
