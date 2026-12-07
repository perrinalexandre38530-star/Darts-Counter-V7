// Read-only check. Uses node:http(s), not fetch + forced exit (Windows libuv crash).
import http from 'node:http';
import https from 'node:https';
const origin=process.argv[2]||'https://multisports-scoring.pages.dev';
const sports=['darts','petanque','pingpong','babyfoot','molkky','foot','esports','tossit','dicegame','running','fit'];
const REVISION=288;
function get(sport,action,query=''){
 const u=new URL(`/api/sports-live/${sport}/${action}?${query}`,origin);
 return new Promise((resolve,reject)=>{
  const client=u.protocol==='https:'?https:http;
  const req=client.get(u,{headers:{Accept:'application/json','Cache-Control':'no-cache'},agent:false},res=>{
   let bytes=0;const chunks=[];
   res.on('data',chunk=>{bytes+=chunk.length;if(bytes>30_000_000){req.destroy(new Error('Réponse trop volumineuse'));return;}chunks.push(chunk);});
   res.on('error',reject);res.on('end',()=>{
    const type=res.headers['content-type']||'',body=Buffer.concat(chunks).toString('utf8');
    if(res.statusCode<200||res.statusCode>=300)return reject(Error(`HTTP ${res.statusCode} (${type})`));
    if(!type.includes('json'))return reject(Error(`HTTP ${res.statusCode}, ${type||'type inconnu'} — Functions absentes, redirection ou mauvais domaine`));
    try{resolve(JSON.parse(body));}catch{reject(Error('JSON invalide'));}
   });
  });
  req.setTimeout(45000,()=>req.destroy(new Error('Délai serveur dépassé')));req.on('error',reject);
 });
}
let pass=0,empty=0,errors=0,wrongRevision=false;
console.log(`Contrôle de production : ${origin}`);
try{
 const h=await get('foot','health',`v=${REVISION}&check=${Date.now()}`);
 wrongRevision=h.service!=='mss-sports-live'||h.revision!==REVISION;
 console.log(`Révision reçue : ${h.revision??'absente'} ; attendue : ${REVISION}`);
 if(wrongRevision)console.error('DÉPLOIEMENT À CORRIGER — le diagnostic des scores continue malgré cette différence.');
 console.log('Configurations présentes (aucun secret affiché) :',h.configured);
}catch(e){wrongRevision=true;console.error('ÉCHEC ROUTAGE :',e.message);}
for(let i=0;i<sports.length;i+=3){
 await Promise.all(sports.slice(i,i+3).map(async sport=>{
  try{
   const b=await get(sport,'overview',`lang=fr&phase=fast&v=${REVISION}`);
   if(b.sport!==sport||!Array.isArray(b.results))throw Error(`Réponse sport incorrecte : ${b.sport??'absent'}`);
   const scores=b.results.filter(r=>[r.winner?.score,r.loser?.score].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0));
   const archived=scores.filter(r=>r.verifiedArchiveOn);
   const supplied=scores.filter(r=>!r.verifiedArchiveOn);
   const recent=supplied.filter(r=>Date.parse(r.playedOn)>Date.now()-7*86400000&&Date.parse(r.playedOn)<=Date.now()).length;
   const dated=scores.map(r=>String(r.playedOn||'')).filter(v=>Number.isFinite(Date.parse(v))).sort().reverse();
   const lines=[`${sport.toUpperCase()} : ${scores.length} scores (${supplied.length} hors archive embarquée, ${archived.length} archives vérifiées) ; ${recent} hors archive sur 7 jours ; dernier : ${dated[0]||'date inconnue'} ; ${b.live?.length||0} directs`];
   for(const d of b.scoreDiagnostics||[])lines.push(`  ${d.id}: ${d.state} (${d.count}) — ${d.detail}`);
   console.log(lines.join('\n'));if(supplied.length)pass++;else empty++;
  }catch(e){errors++;console.error(`${sport.toUpperCase()} : ÉCHEC — ${e.message}`);}
 }));
}
console.log(`${pass}/${sports.length} disciplines avec scores hors archive embarquée ; ${empty} vides ; ${errors} erreurs.`);
if(wrongRevision||empty||errors)process.exitCode=1; // allow open sockets to close normally
