# MSS Universal Sync P5 — V7(111)

## Installation
Overlay the files in this archive on Darts-Counter-V7(111). No new SQL migration, table, subscription, NAS connection or billing change. Existing P1/P2/P4 migrations remain required. Deploy the new client to every device; old clients may not preserve the new team tombstones on writes.

## Changes
- Private teams use the existing P3 per-ID merge/CAS path on initial sync, Realtime, reconnect, restore and media updates. Legacy array payloads remain readable. Explicit private team deletions are account-scoped tombstones; missing entries are not deletions.
- Team metadata is applied without blocking on image downloads. Local image bytes survive when their metadata still matches. Collective projections are excluded from the private collection and the private incremental journal.
- MSS organizations retain their existing authoritative RPCs. The account orchestrator refreshes the organization list, groups and own-profile roster projections on foreground sync cycles (at most once per 120 seconds, except explicit reconnect); no additional interval is installed. Existing organization screen refresh remains in place. A partial fallback or failed read cannot remove a projection. Confirmed server removal or membership revocation removes collective projections, without deleting private teams. Unsubmitted local group drafts are retained in the organization cache.
- Existing limits and retry behavior remain in place. Team collection uses the existing 1 MiB client guard. Shared organization requests add some network usage; no guarantee of unlimited free operation.

## Tests
From project root, after dependencies are installed:
```
node --experimental-strip-types tests/competition-sync-p1.mjs
node tests/competition-sync-p2.mjs
node tests/account-sync-p3.cjs
node tests/private-media-sync-p4.cjs
node tests/team-organization-sync-p5.cjs
node tools/test-organizations-teams-v4.mjs
node tools/test-organizations-final-stabilization-v12.mjs
```
All passed in the patch workspace. Modified TypeScript transpiles; strict isolated typecheck of the pure policy/merge modules passed (TeamEntity stub used to isolate external app dependencies). Full app build and real Supabase multi-device tests were not performed.

## Remaining limitations
- Private team conflicts resolve at record level, not per-field. Old app versions should be updated on all devices before testing deletes.
- The legacy Online Clubs API is not migrated (it may use the old NAS/API transport); this patch covers MSS Organizations, including club-type organizations. No new use of the legacy endpoint is added.
- Offline organization/group creation is still a local draft; no automatic server promotion is implemented. Shared organization media access, revocation of old media cache, P4 image deletion/GC, and realtime organization-wide subscriptions are not completed. Other members' profile IDs are not inserted into private team rosters. Real club membership remains controlled by existing server RPC permissions.
- A provider quota or offline state can delay synchronization. Background organization refresh is not instantaneous.
