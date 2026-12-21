import { History, preparePerfectHistoryRead } from './history';
import { getTrainingDetailedSessions } from '../training/stats/trainingStatsHub';
import { trainingArchiveOwner, awaitTrainingIndividualArchive } from '../training/stats/trainingSessionArchive';
import { getCanonicalAccountScopeId } from './canonicalAccountScope';
import { resolveCanonicalX01ProfileId } from './x01CanonicalIndexStoreV2';

/** Same account-scoped sources used by StatsHub and Training. */
export const perfectSegmentsSources={
  prepare:preparePerfectHistoryRead,
  list:()=>History.list(),
  getCanonicalV4:(id:string)=>History.getCanonicalV4(id),
  resolveProfileId:resolveCanonicalX01ProfileId,
  listTraining:async()=>{
    const owner=trainingArchiveOwner();
    const scope=getCanonicalAccountScopeId();
    if(owner&&owner!==scope)return [];
    await awaitTrainingIndividualArchive();
    if(getCanonicalAccountScopeId()!==scope||trainingArchiveOwner()!==owner)return [];
    return getTrainingDetailedSessions();
  },
};
