import { exportTrainingArchiveSnapshot, trainingArchiveOwner } from './trainingSessionArchive';

const IND = 'dc_training_sessions_v3';
const GROUP = 'dc_training_group_sessions_v4';
const AGG = 'dc_training_stats_v2';
const LEGACY = 'dc_training_stats_v1';
const fields = ['sessions','darts','points','hits','misses','successes','durationMs'] as const;
type Totals = Record<typeof fields[number], number>;
const zero = (): Totals => ({sessions:0,darts:0,points:0,hits:0,misses:0,successes:0,durationMs:0});
const mode = (s:string) => s.trim().toLowerCase() === 'super_bull_training' ? 'training_super_bull' : s.trim().toLowerCase();
function validNumber(x:unknown): x is number { return typeof x === 'number' && Number.isFinite(x) && x >= 0; }
export function reconstructTrainingPreview(individual: unknown[], groups: unknown[], aggregates: unknown) {
  const totals = zero(); const byMode = new Map<string,Totals>(); const byParticipant = new Map<string,Totals>();
  const ids = new Set<string>(); const groupIds = new Set<string>();
  let invalid = 0, duplicates = 0, missingLinks = 0, conflictingLinks = 0;
  const linked = new Map<string,any>();
  for (const raw of individual) {
    const r = raw as any;
    if (!r || typeof r.id !== 'string' || !r.id || typeof r.modeId !== 'string' || !r.modeId.trim() || !validNumber(r.startedAt) || !validNumber(r.endedAt) || r.startedAt > r.endedAt || !['darts','points','hits','misses','durationMs'].every(k=>validNumber(r[k])) || !Number.isInteger(r.darts) || !Number.isInteger(r.hits) || !Number.isInteger(r.misses) || r.hits > r.darts || r.misses > r.darts || typeof r.success !== 'boolean') { invalid++; continue; }
    if (ids.has(r.id)) { duplicates++; continue; } ids.add(r.id); linked.set(r.id,r);
    const k = mode(r.modeId); const m = byMode.get(k) || zero(); byMode.set(k,m);
    const p = typeof r.participantId === 'string' && r.participantId ? (byParticipant.get(r.participantId) || zero()) : null;
    if(p) byParticipant.set(r.participantId,p);
    for(const t of [totals,m,...(p?[p]:[])]) { t.sessions++; t.darts+=r.darts; t.points+=r.points; t.hits+=r.hits; t.misses+=r.misses; t.successes+=Number(r.success); t.durationMs+=r.durationMs; }
  }
  for (const raw of groups) {
    const g = raw as any;
    if (!g || typeof g.id !== 'string' || !g.id || !Array.isArray(g.participants) || typeof g.modeId !== 'string') { invalid++; continue; }
    if(groupIds.has(g.id)) { duplicates++; continue; } groupIds.add(g.id);
    for(const p of g.participants) { const r=linked.get(p?.sessionId); if(!r) missingLinks++; else if(mode(r.modeId)!==mode(g.modeId) || (r.groupSessionId && r.groupSessionId!==g.id) || (p.participantId && r.participantId!==p.participantId)) conflictingLinks++; }
  }
  const stored = (aggregates as any)?.global;
  const differences = fields.map(field => ({field, detailed:totals[field], stored:validNumber(stored?.[field]) ? stored[field] as number : null}));
  return {totals, byMode:Array.from(byMode, ([id,totals])=>({id,totals})), byParticipant:Array.from(byParticipant, ([id,totals])=>({id,totals})), groups:groupIds.size, invalid,duplicates,missingLinks,conflictingLinks,differences};
}
export async function auditTrainingStorage() {
  const owner = trainingArchiveOwner();
  const values:Record<string,string> = {};
  for(const key of [IND,GROUP,AGG,LEGACY]) { const raw=localStorage.getItem(key); if(raw!==null) values[key]=raw; }
  const parseRows=(key:string):unknown[]=>{const v=JSON.parse(values[key]??'[]');if(!Array.isArray(v)) throw new Error('Collection invalide : '+key);return v;};
  const localIndividual=parseRows(IND), localGroup=parseRows(GROUP);
  const archive=owner ? await exportTrainingArchiveSnapshot(owner,values) : null;
  if(trainingArchiveOwner()!==owner || [IND,GROUP,AGG,LEGACY].some(k=>localStorage.getItem(k)!==(values[k]??null))) throw new Error('Données modifiées pendant le contrôle. Relancer le contrôle.');
  const local=reconstructTrainingPreview(localIndividual,localGroup,{});
  const result=reconstructTrainingPreview(archive?.individual??localIndividual,archive?.group??localGroup,JSON.parse(values[AGG]??'{}'));
  return {...result, localDuplicates:local.duplicates, localInvalid:local.invalid, archiveChecked:!!owner, legacyPresent:!!values[LEGACY]};
}
