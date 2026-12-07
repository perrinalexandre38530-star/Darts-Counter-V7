// Only identity presentation is refreshed. Never change entrant IDs, seeding or scores.
export function refreshTournamentProfileSnapshots<T>(tournament:T, profiles:readonly any[]):T {
  const t:any=tournament;
  if(!t || t.__publicSnapshot || !Array.isArray(t.players)) return tournament;
  const byId=new Map(profiles.filter(p=>p?.id).map(p=>[String(p.id),p]));
  const refresh=(entry:any):any=>{
    if(!entry || entry.isBot || entry.isTeam || entry.source==='team' || entry.source==='bot') return entry;
    const p=byId.get(String(entry.profileId || entry.id || ''));
    if(!p) return entry; // deleted or temporarily unavailable: retain last snapshot
    const name=String(p.name || p.displayName || entry.name || 'Joueur');
    const avatar=[p.avatarDataUrl,p.avatarThumbDataUrl,p.avatarUrl,p.avatarPath,p.avatar,p.photoDataUrl,p.photoUrl].find(v=>typeof v==='string' && v.trim() && !v.startsWith('blob:'));
    const oldRevision=Number(entry.avatarUpdatedAt||0), newRevision=Number(p.avatarUpdatedAt||0);
    const next:any={...entry,name};
    // Missing media during hydration is not evidence that the player removed it.
    if(avatar && (!oldRevision || newRevision>=oldRevision || (!newRevision && !entry.avatarDataUrl))) {
      next.avatarDataUrl=avatar;
      // Keep aliases consistent only if the legacy snapshot already has them.
      if ("avatarUrl" in entry) next.avatarUrl=avatar;
      if ("avatar" in entry) next.avatar=avatar;
      if(newRevision) next.avatarUpdatedAt=newRevision;
    }
    return Object.keys(next).every(k=>next[k]===entry[k])?entry:next;
  };
  let changed=false;
  const result:any={...t};
  for(const field of ['players','participants']) if(Array.isArray(t[field])) {
    result[field]=t[field].map((p:any)=>{const n=refresh(p);if(n!==p)changed=true;return n;});
  }
  return changed?result:tournament;
}
