import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{authorize,projectRegistry} from './worker.mjs';
const env={MSS_OWNER_EMAIL:'owner@example.test',MSS_ACCESS_AUD:'test-aud'};
const ctx={access:{aud:'test-aud',getIdentity:async()=>({email:'owner@example.test'})}};
const fixture={schema:'mss.masterplan.registry.v1',masterplan:{missions:[{id:'MSS-0001',etat:'valide',domaine:'Test',description:'Mission',fichiers:['private-path']}],exigences_historiques:[{}],revision_auditee:'fixture',date:'2026-12-15'},historique:[{private:'never-return'}]};
test('no Access, wrong audience, wrong identity, missing config, identity error',async()=>{
 assert.equal(await authorize(env,{}),false);
 assert.equal(await authorize(env,{access:{...ctx.access,aud:'wrong'}}),false);
 assert.equal(await authorize(env,{access:{...ctx.access,getIdentity:async()=>({email:'other@example.test'})}}),false);
 assert.equal(await authorize({},ctx),false);
 assert.equal(await authorize(env,{access:{...ctx.access,getIdentity:async()=>{throw Error()}}}),false);
 assert.equal(await authorize(env,ctx),true);
});
test('projection excludes internal fields and preserves counts',()=>{
 const p=projectRegistry(fixture);assert.equal(p.total,1);assert.equal(p.exigences,1);assert.equal(p.statuts.valide,1);assert.equal('fichiers' in p.missions[0],false);assert.equal('historique' in p,false);
 assert.throws(()=>projectRegistry(null));assert.throws(()=>projectRegistry({...fixture,masterplan:{...fixture.masterplan,missions:[fixture.masterplan.missions[0],fixture.masterplan.missions[0]]}}));
});
test('all paths deny anonymous requests without touching storage',async()=>{
 let reads=0;const e={...env,MSS_REGISTRY:{get:async()=>{reads++;return fixture}}};
 for(const path of ['/','/app.js','/api/registry','/unknown'])assert.equal((await worker.fetch(new Request('https://example.test'+path),e,{})).status,403);
 assert.equal(reads,0);
});
test('owner reads private projection; no mutation or caching',async()=>{
 const e={...env,MSS_REGISTRY:{get:async key=>{assert.equal(key,'registry:current');return fixture}}};
 const r=await worker.fetch(new Request('https://example.test/api/registry'),e,ctx);
 assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.equal((await r.json()).total,1);
 assert.equal((await worker.fetch(new Request('https://example.test/',{method:'POST'}),e,ctx)).status,405);
 assert.equal((await worker.fetch(new Request('https://example.test/api/registry'),env,ctx)).status,503);
 assert.equal((await worker.fetch(new Request('https://example.test/unknown'),e,ctx)).status,404);
 assert.equal((await worker.fetch(new Request('https://example.test/'),e,ctx)).status,200);
});
