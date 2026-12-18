import type { LookupAddress, LookupOptions } from "node:dns";
import type { Lookup } from "./targets";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { assertAddressesAllowed, TargetError } from "./targets";

interface Policy {
  allowPrivate: boolean;
}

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
      const request = client.request(target, { method: init.method, headers: init.headers, lookup, signal: init.signal }, (response) => {
        settle(new Response(null, { status: response.statusCode ?? 0 }));
        response.destroy();
      });
      request.on("error", reject);
      request.end(init.body);
    });
}
