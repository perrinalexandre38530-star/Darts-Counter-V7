// Only the collectible fanfare is optional. Do not ignore other module errors.
export function isOptionalCollectibleSoundLoadError(error: unknown): boolean {
  const message = typeof error === "string" ? error :
    String((error as { message?: unknown } | null)?.message || "");
  return /(?:error loading dynamically imported module|failed to fetch dynamically imported module|importing a module script failed|loading chunk|chunkloaderror)/i.test(message)
    && /(?:\/src\/lib\/collectibleUnlockSound\.ts|\/assets\/collectibleUnlockSound-[A-Za-z0-9_-]+\.js)(?=$|[?&#\s"')])/i.test(message);
}
