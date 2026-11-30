/** Public Cloudflare Pages API; Capacitor and packaged TV have no local Functions. */
export function liveEndpoint(path:string, location:Pick<Location,"protocol"|"hostname">|undefined=typeof window!=="undefined"?window.location:undefined):string {
  const native=typeof window!=="undefined" && (window as any).Capacitor?.isNativePlatform?.()===true;
  const local=native || location && (["localhost","127.0.0.1","[::1]"].includes(location.hostname.toLowerCase()) || ["file:","capacitor:","ionic:","widget:"].includes(location.protocol));
  return `${local?"https://multisports-scoring.pages.dev":""}${path}`;
}
