import React from 'react';
import { allowsWebAds, validWebAdConfig } from './webAdSensePolicy';
import { isKidsRouteActive } from '../kids/routePrivacy';
import { isCapacitorNativeRuntime } from '../lib/nativePlatform';

const env = import.meta.env;
const client = String(env.VITE_ADSENSE_CLIENT || '');
const slot = String(env.VITE_ADSENSE_STATS_SLOT || '');
const host = String(env.VITE_ADSENSE_HOST || '');
let scriptPromise: Promise<void> | undefined;
function loadScript(): Promise<void> {
  if (!scriptPromise) scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('AdSense unavailable'));
    document.head.appendChild(script);
  });
  return scriptPromise;
}
export function WebAdSenseBanner({ fallback }: { fallback: React.ReactNode }) {
  const [allowed, setAllowed] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const node = React.useRef<HTMLModElement>(null);
  const enabled = env.VITE_ADSENSE_ENABLED === 'true' && !isCapacitorNativeRuntime() &&
    typeof window !== 'undefined' && window.location.protocol === 'https:' &&
    validWebAdConfig(client, slot, host, window.location.hostname) && !isKidsRouteActive();
  React.useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let listenerId: number | undefined;
    let attached = false;
    const api = () => (window as any).__tcfapi;
    const attach = () => {
      if (attached || typeof api() !== 'function') return;
      attached = true;
      api()('addEventListener', 2, (tc: any, success: boolean) => {
        listenerId = tc?.listenerId ?? listenerId;
        if (disposed) { if (listenerId != null) api()?.('removeEventListener', 2, () => {}, listenerId); return; }
        setAllowed(success === true && allowsWebAds(tc));
      });
    };
    attach();
    const timer = window.setInterval(attach, 500);
    return () => { disposed = true; window.clearInterval(timer); if (listenerId != null) api()?.('removeEventListener', 2, () => {}, listenerId); };
  }, [enabled]);
  React.useEffect(() => {
    if (!enabled || !allowed || failed || !node.current) return;
    const element = node.current;
    let disposed = false;
    let requested = false;
    const request = () => {
      if (disposed || requested || document.hidden || isKidsRouteActive() || element.clientWidth < 300) return;
      requested = true;
      void loadScript().then(() => {
        if (disposed || !element.isConnected || document.hidden || isKidsRouteActive()) return;
        const w = window as any;
        (w.adsbygoogle = w.adsbygoogle || []).push({});
      }).catch(() => { if (!disposed) setFailed(true); });
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(request) : null;
    observer?.observe(element);
    document.addEventListener('visibilitychange', request);
    request();
    return () => { disposed = true; observer?.disconnect(); document.removeEventListener('visibilitychange', request); };
  }, [enabled, allowed, failed]);
  if (!enabled || !allowed || failed) return <>{fallback}</>;
  return <aside aria-label="Advertisement" style={{width:'100%', minHeight:90, marginBlock:16, textAlign:'center'}}>
    <ins ref={node} className="adsbygoogle" style={{display:'block',width:'100%',height:90}} data-ad-client={client} data-ad-slot={slot}/>
  </aside>;
}
