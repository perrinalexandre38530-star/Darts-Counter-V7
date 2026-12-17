export const KIDS_VISIBILITY_KEY = "mss.kids.visible.v1";
const EVENT = "mss:kids-visibility";
export function getKidsVisible(): boolean {
  try { return localStorage.getItem(KIDS_VISIBILITY_KEY) === "1"; }
  catch { return false; }
}
export function setKidsVisible(visible: boolean): boolean {
  try { localStorage.setItem(KIDS_VISIBILITY_KEY, visible ? "1" : "0"); }
  catch { return false; }
  window.dispatchEvent(new Event(EVENT));
  return true;
}
export function subscribeKidsVisible(listener: () => void): () => void {
  const storage = (e: StorageEvent) => { if (e.key === KIDS_VISIBILITY_KEY || e.key === null) listener(); };
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", storage);
  return () => { window.removeEventListener(EVENT, listener); window.removeEventListener("storage", storage); };
}
