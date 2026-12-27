import { gzipSync } from "node:zlib";
import { compress } from "hono/compress";

/** Off the main thread. Pictures, zips, event streams and already compressed bodies pass through */
export const compressJsonAnswers = compress({ encoding: "gzip", contentTypeFilter: /^application\/json/ });

/** Accepts `x-gzip` and `*`, rejects `q=0`; explicit `gzip;q=0` beats `*` */
export function acceptsEncoding(header: string | undefined, coding: "gzip" | "br"): boolean {
  if (!header) return false;
  const names = coding === "gzip" ? ["gzip", "x-gzip"] : [coding];
  let star = false;
  for (const part of header.toLowerCase().split(",")) {
    const [name, ...params] = part.trim().split(";").map((piece) => piece.trim());
    const q = params.find((param) => param.startsWith("q="));
    const allowed = q === undefined || Number(q.slice(2)) > 0;
    if (names.includes(name)) return allowed;
    if (name === "*") star = allowed;
  }
  return star;
}

/** For large answers shared by many requests */
export interface CompressedJson {
  json: Uint8Array<ArrayBuffer>;
  gzip: Uint8Array<ArrayBuffer>;
}

export function compressJson(value: unknown): CompressedJson {
  const json = new TextEncoder().encode(JSON.stringify(value));
  return { json, gzip: new Uint8Array(gzipSync(json)) };
}

/** Gzip if accepted; `Vary: Accept-Encoding` in both cases so caches keep them apart */
export function negotiateJson(body: CompressedJson, acceptEncoding: string | undefined): { bytes: Uint8Array<ArrayBuffer>; headers: Record<string, string> } {
  const gzip = acceptsEncoding(acceptEncoding, "gzip");
  return {
    bytes: gzip ? body.gzip : body.json,
    headers: { "Content-Type": "application/json; charset=UTF-8", "Vary": "Accept-Encoding", ...(gzip ? { "Content-Encoding": "gzip" } : {}) },
  };
}
