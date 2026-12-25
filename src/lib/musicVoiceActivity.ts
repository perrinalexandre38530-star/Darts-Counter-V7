// Session intent, not the audio element's instantaneous "playing" event.
// A microphone pause must not make the protection disappear and restart itself.
const owners = new Set<object>();
const listeners = new Set<() => void>();
export function isMusicVoiceProtected(): boolean { return owners.size > 0; }
export function subscribeMusicVoiceActivity(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function setMusicVoiceActivity(owner: object, active: boolean): void {
  const before = isMusicVoiceProtected();
  if (active) owners.add(owner); else owners.delete(owner);
  if (before !== isMusicVoiceProtected()) for (const listener of listeners) listener();
}
export function shouldListenForAwena(options: {
  enabled: boolean; visible: boolean; inGame: boolean; android: boolean;
  musicProtected: boolean; explicit: boolean;
}): boolean {
  return options.enabled && options.visible && !options.inGame &&
    (!options.android || !options.musicProtected || options.explicit);
}

// Capacitor reports "web" for an installed Android PWA. The microphone
// still competes with HTML media for Android audio focus in that runtime.
export function isAndroidAudioRuntime(platform: string, userAgent: string): boolean {
  return platform === "android" || /\bAndroid\b/i.test(userAgent);
}
