/* P19: public spectator QR publication regression; no network or credentials needed. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const cache = new Map();
function loadTs(file) {
  const resolved = path.resolve(file);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const source = fs.readFileSync(resolved, 'utf8');
  const out = ts.transpileModule(source, { fileName: resolved, reportDiagnostics: true, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } });
  assert.equal((out.diagnostics || []).length, 0, `TS parse failure: ${resolved}`);
  const mod = {exports:{}}; cache.set(resolved, mod);
  new Function('require','exports','module', out.outputText)((ref) => ref.startsWith('.') ? loadTs(path.resolve(path.dirname(resolved), ref + '.ts')) : require(ref), mod.exports, mod);
  return mod.exports;
}
(async () => {
  const root = path.join(__dirname, '..');
  const api = loadTs(path.join(root, 'functions/api/public-competitions/index.ts'));
  const detail = loadTs(path.join(root, 'functions/api/public-competitions/[id].ts'));
  const objects = new Map();
  const env = { USER_DATA_BUCKET: {
    put: async (key, value) => { objects.set(key, String(value)); return {key}; },
    get: async (key) => objects.has(key) ? {text:async()=>objects.get(key)} : null,
  }};
  const tournament = {
    id:'tour-local-test', name:'Tournoi test P19', status:'running', viewKind:'groups_ko',
    players:[{id:'p1',name:'Joueur A',email:'secret@example.test',privateInfo:{phone:'secret'},avatarUrl:'https://example.test/a.webp'},
             {id:'p2',name:'Joueur B',phone:'00000000'}],
    game:{mode:'x01',rules:{}},stages:[{role:'groups',groups:2,qualifiersPerGroup:1}],
  };
  const matches=[{id:'m1',tournamentId:'tour-local-test',phase:'groups',groupIndex:0,roundIndex:0,aPlayerId:'p1',bPlayerId:'p2',status:'next',aSeedLabel:'1er poule A'}];
  const body=JSON.stringify({tournament,matches});
  const create = await api.onRequestPost({env,request:new Request('https://multisports-scoring.pages.dev/api/public-competitions',{method:'POST',headers:{'content-type':'application/json'},body})});
  assert.equal(create.status,201);
  const made=await create.json();
  assert.match(made.id,/^tour-public-[\da-f-]{36}$/);
  assert.ok(made.key.length>60);
  assert.equal(objects.size,1);
  assert.ok([...objects.keys()][0].startsWith('public-competitions/v1/'));
  const view=await detail.onRequestGet({env,params:{id:made.id},request:new Request(`https://multisports-scoring.pages.dev/api/public-competitions/${made.id}`)});
  assert.equal(view.status,200);
  const visible=(await view.json()).record;
  assert.equal(visible.publicId,made.id);
  assert.equal(visible.matches.length,1);
  assert.equal(visible.matches[0].aSeedLabel,'1er poule A');
  assert.equal(visible.tournament.players[0].email,undefined);
  assert.equal(visible.tournament.players[1].phone,undefined);
  assert.equal(visible.secretHash,undefined);
  assert.equal(JSON.stringify(visible).includes(made.key),false);
  assert.ok(!JSON.stringify(visible).includes('secret@example.test'));
  const malicious = await detail.onRequestPut({env,params:{id:made.id},request:new Request('https://example.test/api/public-competitions/'+made.id,{method:'PUT',headers:{'content-type':'application/json','x-competition-publish-key':'WRONG'},body})});
  assert.equal(malicious.status,403);
  const mutatedBody=JSON.stringify({tournament,matches:[{...matches[0],status:'done',winnerId:'p2',scoreA:0,scoreB:2}]});
  const modified = await detail.onRequestPut({env,params:{id:made.id},request:new Request('https://example.test/api/public-competitions/'+made.id,{method:'PUT',headers:{'content-type':'application/json','x-competition-publish-key':made.key},body:mutatedBody})});
  assert.equal(modified.status,200);
  const again=await detail.onRequestGet({env,params:{id:made.id},request:new Request('https://example.test/api/public-competitions/'+made.id)});
  assert.equal((await again.json()).record.matches[0].winnerId,'p2');
  const unavailable=await api.onRequestPost({env:{},request:new Request('https://example.test/api/public-competitions',{method:'POST',headers:{'content-type':'application/json'},body})});
  assert.equal(unavailable.status,503);
  assert.ok((await unavailable.json()).error.includes('USER_DATA_BUCKET'));
  const oversized=await api.onRequestPost({env,request:{headers:new Headers({'content-length':'12582913'}),text:async()=>body}});
  assert.equal(oversized.status,413);
  const backendPath=path.join(root,'nas-backend/server.js');
  if(fs.existsSync(backendPath)){
    const backend=fs.readFileSync(backendPath,'utf8');
    assert.ok(backend.includes("app.post('/online/competitions', authRequired"));
    assert.ok(backend.includes("app.put('/online/competitions/:id', authRequired"));
    assert.ok(backend.includes("app.get('/online/competitions/:id'"));
    assert.ok(backend.includes('isPublishedCompetitionRow(row)'));
    assert.ok(backend.includes('CREATE TABLE IF NOT EXISTS online_competitions'));
  }
  const frontend=fs.readFileSync(path.join(root,'src/pages/TournamentView.tsx'),'utf8');
  assert.ok(frontend.indexOf('await publishSpectatorTournament(') < frontend.indexOf('await saveOnlineCompetition({'),'R2 doit être la première stratégie');
  assert.ok(!frontend.includes('Configuration requise : liaison KV DC_SYNC'));
  // The actual production domain must point to a public competition ID, never a local IndexedDB ID.
  assert.ok(frontend.includes('publicSpectatorId'));
  console.log('PASS P19: R2 POST/GET/PUT, update, sanitization, size guard, NAS route contracts, fallback order');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
