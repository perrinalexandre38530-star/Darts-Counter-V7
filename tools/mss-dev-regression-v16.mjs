import { checkProposal } from './mss-dev-proposal-core-v13.mjs';

export const DEV_EXECUTION_BLOCK_REASON =
  'Exécution automatique suspendue (MSS-0036) : aucun exécuteur isolé qualifié.';

// This entry point may receive untrusted proposal contents. Inspection is limited
// to the proposal schema and fingerprints. No staging, child process, test,
// compiler or ZIP may run from here until an isolated executor is qualified.
export function qualifyInStaging(root, proposal) {
  const review = checkProposal(root, proposal);
  const changed = review.files.filter(file => file.status === 'PRET_A_REVOIR').map(file => file.path);
  return {
    report: {
      schema: 'mss.dev.regression.v17',
      missionId: review.missionId,
      createdAt: new Date().toISOString(),
      qualification: review.decision,
      changed,
      tests: [
        { id: 'execution-isolation', status: 'NON_EXECUTE', detail: DEV_EXECUTION_BLOCK_REASON },
        { id: 'typecheck-global', status: 'NON_EXECUTE', detail: 'Qualification automatique suspendue.' },
      ],
      decision: 'BLOQUE',
      reason: review.decision === 'BLOQUE'
        ? 'Proposition hors périmètre, refusée ou en conflit.'
        : DEV_EXECUTION_BLOCK_REASON,
    },
    zip: null,
  };
}
