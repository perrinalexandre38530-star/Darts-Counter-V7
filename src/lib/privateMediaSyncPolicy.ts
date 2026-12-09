export type MediaVersion = { sha256: string; revision_ms: number };
export const PRIVATE_MEDIA_MAX_CHARS = 800_000;
export function isPrivateMediaKey(key: string): boolean {
  return /^(profile_avatar|bot_avatar|dartset_main|dartset_thumb|team_logo|team_cover|club_logo|club_cover|gallery_item|avatar_ai_gallery):[a-zA-Z0-9:_-]{1,200}$/.test(key);
}
export function mediaSyncAction(local?: MediaVersion | null, remote?: MediaVersion | null): 'none'|'pull'|'push' {
  if (!local) return remote ? 'pull' : 'none';
  if (!remote) return 'push';
  if (local.sha256 === remote.sha256) return 'none';
  return local.revision_ms > remote.revision_ms ? 'push' : 'pull';
}
export function validPrivateMediaDataUrl(value: string): boolean {
  return value.length <= PRIVATE_MEDIA_MAX_CHARS && /^data:image\/(png|jpeg|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}
