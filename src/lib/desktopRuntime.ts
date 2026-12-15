/** Desktop P3 handshake. Never request native privileges in a normal browser. */
export const MSS_DESKTOP_ORIGIN = "https://multisports-scoring.pages.dev";
export type DesktopRuntimeInfo = { platform: "windows"; version: string; protocol: 1; musicBridge: boolean };
type DesktopHost = { location?: { origin?: string }; __TAURI__?: { core?: { invoke?: (command:string)=>Promise<unknown> } } };
export async function readDesktopRuntime(host: DesktopHost | undefined = typeof window === "undefined" ? undefined : window as unknown as DesktopHost): Promise<DesktopRuntimeInfo | null> {
  if (host?.location?.origin !== MSS_DESKTOP_ORIGIN) return null;
  const invoke = host.__TAURI__?.core?.invoke;
  if (typeof invoke !== "function") return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const raw = await Promise.race([invoke("desktop_info"), new Promise<never>((_,reject)=>{ timer=setTimeout(()=>reject(new Error("Desktop handshake timeout")),3000); })]);
    if (!raw || typeof raw !== "object") return null;
    const v = raw as Record<string,unknown>;
    if (v.platform !== "windows" || v.protocol !== 1 || typeof v.version !== "string" || !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(v.version) || typeof v.musicBridge !== "boolean") return null;
    return { platform:"windows",version:v.version,protocol:1,musicBridge:v.musicBridge };
  } catch { return null; }
  finally { if (timer !== undefined) clearTimeout(timer); }
}
