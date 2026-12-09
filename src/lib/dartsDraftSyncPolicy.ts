// Acknowledgement is the last common value, not the last wall-clock timestamp.
// A concurrent edit of a whole match is never merged dart-by-dart.
export type DraftAck = { digest: string; revision: number; time: number };
export type DraftSyncDecision = "none"|"push"|"pull"|"conflict";
export function decideDraftSync(local:string|null, remote:string|null, base:DraftAck|null, localTime:number, localDigest:string, remoteDigest:string, remoteRevision:number):DraftSyncDecision {
  if(local===remote) return "none";
  if(local===null) return remote===null?"none":"pull";
  if(remote===null) return base ? "conflict" : "push"; // a previously seen row physically removed is ambiguous
  if(!base) return "conflict"; // two pre-existing snapshots, no proof of ordering
  const localUnchanged=localDigest===base.digest;
  const remoteUnchanged=remoteDigest===base.digest && remoteRevision>=base.revision;
  if(localUnchanged && remoteRevision>=base.revision) return "pull";
  if(remoteUnchanged && localTime>base.time) return "push";
  if(remoteUnchanged && localTime<base.time) return "pull"; // old restored snapshot
  return "conflict";
}
