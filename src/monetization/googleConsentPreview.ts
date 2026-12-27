import { isCapacitorNativeRuntime } from '../lib/nativePlatform';
import { isKidsRouteActive } from '../kids/routePrivacy';

// A8: explicit production-only CMP preview. No ad slot or ad request here.
export function initGoogleConsentPreview(): void {
  if (typeof window === 'undefined' || isCapacitorNativeRuntime()) return;
  const { location } = window;
  if (location.protocol !== 'https:' || location.hostname !== 'multisports-scoring.pages.dev' || location.pathname !== '/' || location.hash || isKidsRouteActive()) return;
  const query = new URLSearchParams(location.search);
  if (query.get('fc') !== 'alwaysshow' || (query.has('fctype') && query.get('fctype') !== 'gdpr')) return;
  // Preview only while manual web ad serving is disabled.
  if (import.meta.env.VITE_ADSENSE_ENABLED === 'true') return;
  if (document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')) return;
  const script = document.createElement('script');
  script.id = 'mss-google-consent-preview';
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5323277022978157';
  script.onerror = () => console.warn('[MSS CMP] Google tag failed to load; check Network and blockers.');
  document.head.appendChild(script);
}
