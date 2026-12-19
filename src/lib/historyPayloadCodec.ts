import * as LZString from "lz-string";

// Same, lossless codec for History, V4, restore, individual backups and worker.
// A nonempty output from the wrong decoder is not proof of valid JSON.
export function decodeStoredHistoryPayload(raw: unknown): any | null {
  if (typeof raw !== "string" || !raw.length) return null;
  const parse = (value: unknown) => {
    if (typeof value !== "string") return null;
    try {
      const obj = JSON.parse(value);
      return obj && typeof obj === "object" && Object.keys(obj).length > 0 ? obj : null;
    } catch { return null; }
  };
  const direct = parse(raw);
  if (direct) return direct;
  const attempts = [() => LZString.decompressFromUTF16(raw), () => LZString.decompress(raw)];
  if (/^[A-Za-z0-9+/=\r\n]+$/.test(raw)) {
    attempts.push(() => LZString.decompressFromBase64(raw));
    attempts.push(() => {
      const bin = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
      return new TextDecoder("utf-8", { fatal: true }).decode(bin);
    });
  }
  if (/^[A-Za-z0-9+\-$ ]+$/.test(raw)) attempts.push(() => LZString.decompressFromEncodedURIComponent(raw));
  for (const decode of attempts) {
    try { const result = parse(decode()); if (result) return result; } catch { /* try next encoding */ }
  }
  return null;
}

export function encodeStoredHistoryPayload(payload: unknown): string {
  if (payload == null) return "";
  const value = typeof payload === "string" ? decodeStoredHistoryPayload(payload) : payload;
  if (!value || typeof value !== "object") throw new Error("Détail History non structuré : écriture refusée.");
  const json = JSON.stringify(value);
  const encoded = LZString.compressToUTF16(json);
  if (!encoded || LZString.decompressFromUTF16(encoded) !== json) throw new Error("Échec de compression History : écriture refusée.");
  return encoded;
}
