import { gzipSync } from "node:zlib";
import { compress } from "hono/compress";

/**
 * Compresses every JSON answer for clients that take gzip, away from the main thread. Pictures, zips and event streams
 * go out as they are, and so does what is compressed already (see `negotiateJson`).
 */
export const compressJsonAnswers = compress({ encoding: "gzip", contentTypeFilter: /^application\/json/ });

/**
 * Whether an `Accept-Encoding` header takes a content coding: listed (gzip also as x-gzip) or `*`, without `q=0`. An
 * explicit `gzip;q=0` wins over `*`.
 */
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

/** A JSON body as bytes, plain and gzip-compressed, for answers that are large and the same for many requests */
export interface CompressedJson {
  json: Uint8Array<ArrayBuffer>;
  gzip: Uint8Array<ArrayBuffer>;
}

export function compressJson(value: unknown): CompressedJson {
  const json = new TextEncoder().encode(JSON.stringify(value));
  return { json, gzip: new Uint8Array(gzipSync(json)) };
}

/**
 * The bytes and headers to send a compressed JSON body with: gzip when the request takes it, plain otherwise. Both
 * name `Accept-Encoding` in `Vary`, so a cache keeps them apart.
 */
export function negotiateJson(body: CompressedJson, acceptEncoding: string | undefined): { bytes: Uint8Array<ArrayBuffer>; headers: Record<string, string> } {
  const gzip = acceptsEncoding(acceptEncoding, "gzip");
  return {
    bytes: gzip ? body.gzip : body.json,
    headers: { "Content-Type": "application/json; charset=UTF-8", "Vary": "Accept-Encoding", ...(gzip ? { "Content-Encoding": "gzip" } : {}) },
  };
}
