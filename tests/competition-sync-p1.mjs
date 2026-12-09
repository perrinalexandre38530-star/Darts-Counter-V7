import assert from 'node:assert/strict';
import { mergeCompetitionDocuments as merge, competitionDigest as digest, normalizeCompetitionDocument as normalize } from '../src/lib/tournaments/competitionSyncMerge.ts';
const t = (id, updatedAt, name=id) => ({id,updatedAt,name,source:'local',ownerOnlineUserId:'uid'});
const m = (id,updatedAt,scoreA=0) => ({id,updatedAt,scoreA});
const doc = (tournament,matches=[],matchDeleted={}) => ({tournament,matches,matchDeleted});
const a = doc(t('A',20,'V3'),[m('A1',10,1),m('A2',25,2)]);
const b = doc(t('A',10,'V2'),[m('A1',30,3),m('A3',12,4)]);
const result = merge(a,b);
assert.equal(result.tournament.name,'V3');
assert.deepEqual(result.matches.map(x=>[x.id,x.scoreA]),[['A1',3],['A2',2],['A3',4]]);
assert.equal(await digest(result),await digest(merge(b,a)));
// An empty or partial device is not a deletion.
assert.equal(merge(doc(null),a).matches.length,2);
assert.equal(merge(a,doc(null)).tournament.id,'A');
// Older restore cannot override a newer match; explicit deletions do not resurrect.
assert.equal(merge(a,doc(t('A',1),[m('A2',2,0)])).matches.find(x=>x.id==='A2').scoreA,2);
const deletion=doc(t('A',40),[],{A2:40});
assert.equal(merge(a,deletion).matches.some(x=>x.id==='A2'),false);
assert.equal(merge(deletion,a).matches.some(x=>x.id==='A2'),false);
assert.deepEqual(merge(a,{tournament:null,matches:[],deletedAt:50}),{tournament:null,matches:[],deletedAt:50});
assert.deepEqual(merge({tournament:null,matches:[],deletedAt:50},a),{tournament:null,matches:[],deletedAt:50});
assert.equal(await digest(a),await digest({...a,matches:[...a.matches].reverse()}));
assert.equal(await digest(a),await digest(JSON.parse(JSON.stringify(a))));
assert.notEqual(await digest(a),await digest(b));
assert.equal(merge(doc(t('A',20,'local')),doc(t('A',20,'serveur'))).tournament.name,'serveur');
assert.equal(normalize(doc(t('A',1),[m('A1',1),m('A1',2,7)])).matches[0].scoreA,7);
// Full collection reconciliation: each distinct ID exists on both devices.
const phone=new Map([['A',a],['B',doc(t('B',1))],['D',doc(t('D',1))]]);
const pc=new Map([['A',b],['C',doc(t('C',1))]]);
for (const id of new Set([...phone.keys(),...pc.keys()])) {
 const l=phone.get(id),r=pc.get(id);const merged=l&&r?merge(l,r):normalize(l||r);phone.set(id,merged);pc.set(id,merged);
}
assert.deepEqual([...phone.keys()].sort(),['A','B','C','D']);
assert.deepEqual([...pc.keys()].sort(),['A','B','C','D']);
for(const id of phone.keys())assert.equal(await digest(phone.get(id)),await digest(pc.get(id)));
console.log('PASS competition sync P1: union, revisions, independent match edits, tombstones, stale restore, digest, two-device convergence');
