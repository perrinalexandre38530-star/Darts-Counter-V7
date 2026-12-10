import { readFirstLocalUserMediaFallback, dartSetMainMediaKey, dartSetThumbMediaKey } from "../lib/userMediaFallback";
import * as React from "react";
import {
  getDartSetMainImageSrc,
  getDartSetPresetImageSrc,
  getDartSetThumbImageSrc,
  resolveDartSetBestImageSrc,
  resolveDartSetLocalImageSrc,
  resolveDartSetRecoveryImageSrc,
} from "../lib/dartSetsStore";

type Props = {
  set?: any | null;
  src?: string | null;
  preferThumb?: boolean;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
  fallback?: React.ReactNode;
  loading?: "eager" | "lazy";
  recovery?: "full" | "local" | "none";
};

type CacheValue = string | null | Promise<string | null>;
const resolvedImageCache = new Map<string, CacheValue>();

// PERF/FIX V71 : le cache de résolution est module-global pour éviter des lectures
// IndexedDB répétées, mais il doit être invalidé quand une photo de DartSet vient
// d’être importée/restaurée. Sinon une ancienne URL cassée/null peut rester mémorisée
// même si les pixels sont désormais présents dans le coffre média local.
function clearResolvedDartSetImageCache() {
  resolvedImageCache.clear();
}

try {
  if (typeof window !== "undefined") {
    const events = ["dc-dartsets-updated", "dc-user-media-restored", "dc-background-restore-finished", "dc-user-media-updated"];
    for (const eventName of events) window.addEventListener(eventName, clearResolvedDartSetImageCache as EventListener);
    window.addEventListener("storage", (event: StorageEvent) => {
      const key = String(event?.key || "");
      if (!key || /dart.?set|user.?media/i.test(key)) clearResolvedDartSetImageCache();
    });
  }
} catch {}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function setIdentity(set: any, preferThumb: boolean): string {
  if (!set || typeof set !== "object") return `none:${preferThumb ? "t" : "m"}`;
  const id = text(set.id || set.dartSetId || set.setId || set.name || "unknown");
  const mediaRev = String(
    set.mediaUpdatedAt ||
      set.updatedAt ||
      set.mainImageAssetId ||
      set.thumbImageAssetId ||
      set.photoAssetId ||
      0
  );
  const media = [set.mainImageUrl, set.thumbImageUrl, set.photoDataUrl, set.mainImageDataUrl, set.photoThumbDataUrl]
    .map((value) => {
      const src = text(value);
      return src ? `${src.length}:${src.slice(0, 18)}:${src.slice(-18)}` : "0";
    })
    .join("|");
  return `${id}:${mediaRev}:${media}:${preferThumb ? "thumb" : "main"}`;
}

function syncCandidates(set: any, explicitSrc?: string | null, preferThumb = false): string[] {
  const normal = preferThumb
    ? [getDartSetThumbImageSrc(set), getDartSetMainImageSrc(set)]
    : [getDartSetMainImageSrc(set), getDartSetThumbImageSrc(set)];
  const preset = preferThumb
    ? [getDartSetPresetImageSrc(set, true), getDartSetPresetImageSrc(set, false)]
    : [getDartSetPresetImageSrc(set, false), getDartSetPresetImageSrc(set, true)];
  const candidates = [text(explicitSrc), ...normal.map(text), ...preset.map(text)].filter(Boolean);
  return Array.from(new Set(candidates));
}

function resolveCached(set: any, preferThumb: boolean, recovery: "full" | "local" | "none"): Promise<string | null> {
  const key = `${setIdentity(set, preferThumb)}:${recovery}`;
  const cached = resolvedImageCache.get(key);
  if (typeof cached === "string" || cached === null) return Promise.resolve(cached ?? null);
  if (cached && typeof (cached as Promise<string | null>).then === "function") {
    return cached as Promise<string | null>;
  }

  const resolver = recovery === "local" ? resolveDartSetLocalImageSrc : resolveDartSetBestImageSrc;
  const pending = resolver(set, preferThumb)
    .then((src) => {
      const normalized = text(src) || null;
      if (resolvedImageCache.get(key) === pending) {
        if (normalized) resolvedImageCache.set(key, normalized);
        else resolvedImageCache.delete(key);
      }
      return normalized;
    })
    .catch(() => {
      if (resolvedImageCache.get(key) === pending) resolvedImageCache.delete(key);
      return null;
    });
  resolvedImageCache.set(key, pending);
  return pending;
}

/**
 * Image DartSet robuste :
 * - tente d'abord le coffre média local/IndexedDB (utile après restauration Android),
 * - retombe sur les URLs historiques puis sur l'image du preset embarquée,
 * - masque l'élément IMG tant qu'il n'est pas réellement chargé : aucune icône
 *   navigateur "image cassée" n'est visible dans le sélecteur.
 */
const DartSetImage: React.FC<Props> = ({
  set,
  src = null,
  preferThumb = true,
  alt = "",
  className,
  style,
  fallback = <span aria-hidden="true">🎯</span>,
  loading = "lazy",
  recovery = "full",
}) => {
  const identity = React.useMemo(
    () => `${setIdentity(set, preferThumb)}:${text(src)}`,
    [set, preferThumb, src]
  );
  const candidates = React.useMemo(
    () => syncCandidates(set, src, preferThumb),
    // Les parents recréent souvent le même objet DartSet. L'identité média évite
    // de remettre l'image à zéro et de relancer IndexedDB/R2 à chaque render.
    [identity, src, preferThumb]
  );

  const immediate = React.useMemo(() => {
    const first = candidates[0] || "";
    return /^(data:image\/|blob:)/i.test(first) ? first : null;
  }, [candidates]);

  const [mediaRevision, refreshMedia] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    if (!set) return;
    const refresh = (event: Event) => {
      const key = String((event as CustomEvent).detail?.key || "");
      const id = String(set.id || set.dartSetId || set.setId || "");
      if (event.type === "dc-user-media-updated" && key && ![set.mainMediaKey, set.thumbMediaKey, set.r2MainMediaKey, set.r2ThumbMediaKey, `dartset_main:${id}`, `dartset_thumb:${id}`].includes(key)) return;
      refreshMedia();
    };
    const events = ["dc-dartsets-updated", "dc-user-media-restored", "dc-background-restore-finished", "dc-user-media-updated"];
    events.forEach(e => window.addEventListener(e, refresh));
    return () => events.forEach(e => window.removeEventListener(e, refresh));
  }, [identity]);
  const [resolvedSrc, setResolvedSrc] = React.useState<string | null>(immediate);
  const [loaded, setLoaded] = React.useState(false);
  const [failedAll, setFailedAll] = React.useState(false);
  const triedRef = React.useRef<Set<string>>(new Set());
  const recoveryAttemptedRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    let cancelled = false;
    triedRef.current = new Set();
    recoveryAttemptedRef.current = new Set();
    setFailedAll(false);
    setLoaded(false);
    setResolvedSrc(immediate);

    if (!set || recovery === "none") {
      setResolvedSrc(candidates[0] || null);
      return () => { cancelled = true; };
    }

    // data:image/blob = photo importée déjà prête : aucun aller-retour IDB/R2 n'est
    // nécessaire avant le premier paint.
    if (immediate && mediaRevision === 0 && set.kind !== "photo") return () => { cancelled = true; };
    if (mediaRevision > 0 || set.kind === "photo") {
      const id = String(set.id || set.dartSetId || set.setId || "");
      const keys = preferThumb ? [dartSetThumbMediaKey(id),dartSetMainMediaKey(id)] : [dartSetMainMediaKey(id),dartSetThumbMediaKey(id)];
      void readFirstLocalUserMediaFallback(keys).then(value => {
        if (!cancelled && value) setResolvedSrc(value);
        else if (!cancelled) void resolveCached(set,preferThumb,recovery).then(next => { if (!cancelled) setResolvedSrc(text(next) || candidates[0] || null); });
      }).catch(() => undefined);
      return () => { cancelled = true; };
    }

    void resolveCached(set, preferThumb, recovery).then((localOrBest) => {
      if (cancelled) return;
      const next = text(localOrBest) || candidates[0] || null;
      setResolvedSrc(next);
    });

    return () => { cancelled = true; };
  }, [identity, preferThumb, immediate, candidates, recovery, mediaRevision]);

  React.useEffect(() => {
    setLoaded(false);
  }, [resolvedSrc]);

  const recoveryGeneration = React.useRef(0);
  React.useLayoutEffect(() => {
    recoveryGeneration.current++;
    return () => { recoveryGeneration.current++; };
  }, [identity, recovery, mediaRevision]);
  const onError = React.useCallback(() => {
    const generation = recoveryGeneration.current;
    const failed = text(resolvedSrc);
    if (failed) triedRef.current.add(failed);

    const advanceSyncCandidate = () => {
      if (generation !== recoveryGeneration.current) return;
      const ordered = Array.from(new Set([text(resolvedSrc), ...candidates].filter(Boolean)));
      const next = ordered.find((candidate) => !triedRef.current.has(candidate)) || null;
      if (next) {
        setLoaded(false);
        setFailedAll(false);
        setResolvedSrc(next);
        return;
      }
      setLoaded(false);
      setFailedAll(true);
      setResolvedSrc(null);
    };

    // FIX V73 : si l'URL réellement affichée vient d'échouer, ne pas simplement
    // essayer une autre vieille URL du même objet. On force d'abord le coffre média
    // local/R2 avec les alias du DartSet, exactement comme la carte "Set of darts".
    if (set && recovery === "full" && failed && !recoveryAttemptedRef.current.has(failed)) {
      recoveryAttemptedRef.current.add(failed);
      setLoaded(false);
      void resolveDartSetRecoveryImageSrc(set, preferThumb, failed)
        .then((recovered) => {
          if (generation !== recoveryGeneration.current) return;
          const next = text(recovered);
          if (next && next !== failed && !triedRef.current.has(next)) {
            setFailedAll(false);
            setResolvedSrc(next);
            return;
          }
          advanceSyncCandidate();
        })
        .catch(() => advanceSyncCandidate());
      return;
    }

    advanceSyncCandidate();
  }, [resolvedSrc, candidates, set, recovery, preferThumb]);

  const showFallback = !resolvedSrc || !loaded || failedAll;

  return (
    <span
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
      }}
    >
      {showFallback ? (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
          }}
        >
          {fallback}
        </span>
      ) : null}
      {resolvedSrc && !failedAll ? (
        <img
          src={resolvedSrc}
          alt={alt}
          className={className}
          style={{ ...style, opacity: loaded ? 1 : 0, visibility: loaded ? "visible" : "hidden", display: "block" }}
          loading={loading}
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={onError}
        />
      ) : null}
    </span>
  );
};

export default React.memo(DartSetImage);
