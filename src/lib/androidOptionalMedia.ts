import { Capacitor } from "@capacitor/core";
import { contentPackAssetUrl, type ContentPackId } from "./contentPacks";
import { CONTENT_PACK_CATALOG } from "./contentPackCatalog.generated";
const roots: [string, ContentPackId][] = [["/awena/academy/", "academy-visuals"], ["/images/mss-bots/", "mss-bots-deck"], ["/images/mss-legends/", "mss-legends-deck"], ["/images/collectible-legends/", "legends-gallery"], ["/sounds/x01-ambient/", "stadium-x01"]];
const known = new Map(roots.map(([root,id]) => [root,new Set<string>(CONTENT_PACK_CATALOG[id].files.map(f=>f.path))]));
export function androidOptionalMedia(url: string): string {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return url;
  for (const [root,id] of roots) {
    if (!url.startsWith(root)) continue;
    const rel=url.slice(root.length);
    if (known.get(root)?.has(rel)) return contentPackAssetUrl(id,rel);
  }
  return url;
}
