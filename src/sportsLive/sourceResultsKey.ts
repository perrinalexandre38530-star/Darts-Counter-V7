import type { SportLiveSource } from "./types";

/** Catalog abbreviations sometimes differ from the actual provider sourceName. */
export function sourceResultsKey(source: Pick<SportLiveSource,"id"|"name"|"shortName">): string {
  const id=source.id.toLowerCase();
  if (/(?:^|-)dartconnect$/.test(id) || /^dctv$/i.test(source.shortName||"")) return "DartConnect";
  if (id==="babyfoot-itsf-results") return "ITSF";
  return (source.shortName||source.name).trim().slice(0,70);
}
