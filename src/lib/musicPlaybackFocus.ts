// Session-only arbitration between external music and MSS ambience. Never mute
// speech, game effects or the global audio preference. Multiple mounted ambient
// elements (including previews) are stopped synchronously, including late plays.
const externalOwners = new Set<object>();
const ambientStops = new Set<() => void>();
export function isExternalMusicFocused(): boolean { return externalOwners.size > 0; }
export function claimExternalMusicFocus(owner: object): void {
  externalOwners.add(owner);
  for (const stop of ambientStops) stop();
}
export function releaseExternalMusicFocus(owner: object): void { externalOwners.delete(owner); }
export function registerMssAmbientStop(stop: () => void): () => void {
  ambientStops.add(stop);
  if (isExternalMusicFocused()) stop();
  return () => { ambientStops.delete(stop); };
}
