import type { LookupAddress, LookupOptions } from "node:dns";
import type { IncomingMessage } from "node:http";
import type { Lookup, TargetPolicy } from "./targets";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { assertAddressesAllowed, TargetError } from "./targets";

type Policy = TargetPolicy;

type LookupCallback = (error: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

/**
 * A `lookup` for node:http that resolves the name itself and hands the socket only addresses that pass the target
 * check. The check runs at the moment of connecting, so a name that answers differently the second time (DNS
 * rebinding) cannot lead the request to an address the check never saw.
 */
export function vettedLookup(policy: Policy, resolve: Lookup) {
  return (hostname: string, options: LookupOptions, callback: LookupCallback): void => {
    resolve(hostname)
      .then((addresses) => {
        if (addresses.length === 0) {
          throw new TargetError("unresolvable", "The host name could not be resolved");
        }
        assertAddressesAllowed(addresses, policy);
        const entries = addresses.map((address) => ({ address, family: isIP(address) }));
        if (options.all) {
          callback(null, entries);
        } else {
          callback(null, entries[0]!.address, entries[0]!.family);
        }
      })
      .catch((error: unknown) => callback(error instanceof TargetError ? error : new TargetError("unresolvable", "The host name could not be resolved"), ""));
  };
}

export interface PinnedRequest {
  method: string;
  headers: Record<string, string>;
  body: string;
  signal?: AbortSignal;
  /** node:http never follows redirects; the field is there for the fetch the tests pass in */
  redirect?: "manual";
}

/**
 * Wraps the response callback of node:http. What it throws would otherwise be an error nobody caught, which stops the
 * server: `Response` refuses a status outside 200 to 599 (some sites answer programs with 999), and a header it cannot
 * hold. Here it fails this one request.
 */
function answering(reject: (error: unknown) => void, handle: (response: IncomingMessage) => void) {
  return (response: IncomingMessage): void => {
    try {
      handle(response);
    } catch (error) {
      response.destroy();
      reject(error);
    }
  };
}

/**
 * Sends a webhook request over node:http(s) with the vetted lookup. The URL keeps its host name, so the Host header
 * and the TLS server name (SNI and certificate check) stay the name, while the socket goes to the vetted address.
 * Redirects are never followed. Only the status comes back; the body is thrown away.
 */
export function createPinnedFetch(policy: Policy, resolve: Lookup) {
  const lookup = vettedLookup(policy, resolve);
  return (url: string, init: PinnedRequest): Promise<Response> =>
    new Promise((settle, reject) => {
      const target = new URL(url);
      const client = target.protocol === "https:" ? https : http;
      const answer = answering(reject, (response) => {
        settle(new Response(null, { status: response.statusCode ?? 0 }));
        response.destroy();
      });
      const request = client.request(target, { method: init.method, headers: init.headers, lookup, signal: init.signal }, answer);
      request.on("error", reject);
      request.end(init.body);
    });
}

export interface PinnedGetRequest {
  /** GET unless something is sent (servers of a community post to each other) */
  method?: string;
  body?: string;
  headers: Record<string, string>;
  signal?: AbortSignal;
}

/** The decoder for a `Content-Encoding`, or undefined for plain bytes; an encoding we do not know is refused by the caller */
function decoderFor(encoding: string | undefined) {
  switch (encoding?.trim().toLowerCase()) {
    case undefined:
    case "":
    case "identity":
      return null;
    case "gzip":
    case "x-gzip":
      return createGunzip();
    case "deflate":
      return createInflate();
    case "br":
      return createBrotliDecompress();
    default:
      return undefined;
  }
}

/**
 * A request over node:http(s) with the vetted lookup, like createPinnedFetch, but the response comes back whole: status,
 * headers and a body stream (decoded when the server compressed it). Redirects are never followed; the caller
 * checks the next address and asks again. The caller reads only as much of the body as it accepts and cancels the rest.
 */
export function createPinnedGet(policy: Policy, resolve: Lookup) {
  const lookup = vettedLookup(policy, resolve);
  return (url: string, init: PinnedGetRequest): Promise<Response> =>
    new Promise((settle, reject) => {
      const target = new URL(url);
      const client = target.protocol === "https:" ? https : http;
      const headers = { "accept-encoding": "gzip, deflate, br", ...init.headers };
      const answer = answering(reject, (response) => {
        const decoder = decoderFor(response.headers["content-encoding"]);
        if (decoder === undefined) {
          response.destroy();
          reject(new Error("Unsupported content encoding"));
          return;
        }
        const responseHeaders = new Headers();
        for (const [name, value] of Object.entries(response.headers)) {
          if (name !== "content-encoding" && name !== "content-length" && value !== undefined) {
            responseHeaders.set(name, Array.isArray(value) ? value.join(", ") : value);
          }
        }
        let source: Readable = response;
        if (decoder) {
          response.on("error", (error) => decoder.destroy(error));
          source = response.pipe(decoder);
        }
        settle(new Response(Readable.toWeb(source) as ReadableStream<Uint8Array>, { status: response.statusCode ?? 0, headers: responseHeaders }));
      });
      const request = client.request(target, { method: init.method ?? "GET", headers, lookup, signal: init.signal }, answer);
      request.on("error", reject);
      request.end(init.body);
    });
}
