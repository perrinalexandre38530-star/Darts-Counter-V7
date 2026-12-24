// Local gain only: the existing master/arcade preference remains authoritative.
export const X01_INTRO_GAIN = 0.70;
export const X01_CROWD_GAIN = 0.95;

// The transition is not the lifetime of the sound. One instance per match,
// retained while the next leg is played. Never overlay two copies.
export function createX01CrowdCelebration(makeAudio: () => HTMLAudioElement) {
  let active: HTMLAudioElement | null = null;
  let lastKey: string | null = null;
  let pending = 0;
  let volume = 0;
  const release = () => {
    if (!active) return;
    active.onended = null;
    active.onerror = null;
    active.pause();
    active = null;
  };
  const drain = () => {
    if (active || !pending || !volume) return;
    pending--;
    const audio = makeAudio();
    active = audio;
    audio.volume = volume;
    const finish = () => {
      if (active !== audio) return;
      release();
      drain();
    };
    audio.onended = finish;
    audio.onerror = finish;
    audio.play().catch(finish);
  };
  return {
    update(key: string | null, nextVolume: number) {
      volume = Math.max(0, Math.min(1, nextVolume || 0));
      if (!volume) { pending = 0; release(); }
      else if (active) active.volume = volume;
      if (key && key !== lastKey) {
        lastKey = key;
        if (volume) pending++;
      }
      drain();
    },
    reset() { pending = 0; lastKey = null; release(); },
  };
}
