// Resolve only presentation metadata. Never change a saved participant ID or use a name
// to select another person's avatar. The ProfileAvatar component resolves actual media.
const arr = (v: any): any[] => Array.isArray(v) ? v : [];
const idsOf = (p: any): string[] => (typeof p === 'string' ? [p] : [p?.profileId, p?.profile?.id, p?.id, p?.playerId, p?.temporaryPlayerId, p?.selectedPlayerId, p?.pid, p?._id])
  .map(v => String(v ?? '').trim()).filter(Boolean);
const firstName = (p: any): string => String(p?.name || p?.playerName || p?.displayName || p?.nickname || p?.label || '').trim();
const image = (v: any): string | null => {
  const s = typeof v === 'string' ? v.trim() : typeof v?.default === 'string' ? v.default.trim() : '';
  return s && !/^data:image\/svg\+xml/i.test(s) && !/^blob:/i.test(s) && /^(?:data:image\/|https?:\/\/|\/|\.\.?\/)/i.test(s) ? s : null;
};
const imageOf = (p: any) => [p?.avatarThumbDataUrl, p?.avatarDataUrl, p?.avatarUrl, p?.avatar_url, p?.avatarPath, p?.avatar, p?.photoDataUrl, p?.photoUrl, p?.imageUrl, p?.picture, p?.profile?.avatarThumbDataUrl, p?.profile?.avatarDataUrl, p?.profile?.avatarUrl, p?.profile?.avatar].map(image).find(Boolean) || null;
export function historyMedallionProfile(entry: any, player: any, store: any, links: Record<string,string> = {}, fallbackEntry?: any) {
  const playerIds = idsOf(player);
  const linkedId = playerIds.map(id => links[id]).find(Boolean);
  const pools = [entry, fallbackEntry].flatMap(e => [e?.players, e?.summary?.players, e?.summary?.rankings, e?.summary?.ranking,
    e?.payload?.players, e?.payload?.config?.players, e?.payload?.summary?.players,
    e?.payload?.summary?.rankings, e?.payload?.state?.players, e?.decoded?.players,
    e?.decoded?.config?.players, e?.decoded?.summary?.rankings, e?.resume?.config?.players]);
  const initialIds = [...new Set([linkedId, ...playerIds].filter(Boolean) as string[])];
  const snapshots = [player, ...pools.flatMap(pool=>Array.isArray(pool)?pool:pool&&typeof pool==="object"?Object.values(pool):[]).filter(p => idsOf(p).some(id => initialIds.includes(id)))];
  // A detailed reload may strip profileId; recover an explicit reference from
  // the same participant in the route snapshot, never by display name.
  const snapshotProfileId = snapshots.map(p => p?.profileId || p?.profile?.id).find(Boolean);
  const explicitId = linkedId || player?.profileId || player?.profile?.id || snapshotProfileId;
  const matchingIds = [...new Set([explicitId, ...initialIds].filter(Boolean) as string[])];
  const profiles = [store?.profiles, store?.profiles?.list, store?.localProfiles, store?.bots, store?.cpuBots, store?.friends].flatMap(arr);
  const current = matchingIds.map(id => profiles.find(p => idsOf(p).includes(id))).find(Boolean);
  const snapshot = snapshots.find(p => imageOf(p));
  const mediaSnapshot = snapshots.find(p => p?.avatarAssetId || p?.avatarThumbAssetId || p?.profile?.avatarAssetId || p?.profile?.avatarThumbAssetId);
  const src = imageOf(current) || imageOf(snapshot);
  const id = String(current?.id || explicitId || playerIds[0] || '');
  const name = firstName(player) || firstName(current) || firstName(snapshot) || 'Joueur';
  // Pass the real ID and media refs even when no URL is embedded; ProfileAvatar
  // can retrieve the existing thumbnail/media from its canonical local sources.
  return {
    id, name,
    avatarDataUrl: src?.startsWith('data:image/') ? src : null,
    avatarUrl: src && !src.startsWith('data:image/') ? src : null,
    avatarUpdatedAt: Number(current?.avatarUpdatedAt || snapshot?.avatarUpdatedAt || 0) || null,
    avatarAssetId: current?.avatarAssetId || mediaSnapshot?.avatarAssetId || mediaSnapshot?.profile?.avatarAssetId || null,
    avatarThumbAssetId: current?.avatarThumbAssetId || mediaSnapshot?.avatarThumbAssetId || mediaSnapshot?.profile?.avatarThumbAssetId || null,
    isBot: !!(current?.isBot || player?.isBot),
  };
}

// Reports must retain the match participant ID for metrics, even when the image
// belongs to a separately linked profile. This is a read-only display projection.
export function historyReportPlayer(entry: any, player: any, store: any, links: Record<string,string> = {}, fallbackEntry?: any) {
  const medallionProfile = historyMedallionProfile(entry, player, store, links, fallbackEntry);
  return {
    id: typeof player === 'string' ? player : (player?.id || player?.profileId || player?.playerId),
    name: firstName(player) || '—',
    avatarDataUrl: medallionProfile.avatarDataUrl || medallionProfile.avatarUrl,
    avatarUrl: medallionProfile.avatarUrl,
    medallionProfile,
  };
}
