import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { createIpMatcher, normalizeIp } from "../clientIp";

export type TargetErrorCode = "invalid_url" | "scheme_not_allowed" | "blocked_target" | "unresolvable";

export class TargetError extends Error {
  constructor(readonly code: TargetErrorCode, message: string) {
    super(message);
  }
}

/** Resolves a host name to all its addresses; injectable for tests */
export type Lookup = (hostname: string) => Promise<string[]>;

export const resolveHost: Lookup = async (hostname) => (await dnsLookup(hostname, { all: true })).map((entry) => entry.address);

/** Addresses on the local network or this machine: allowed only with the switch of the feature that calls (`allow_private_targets` of webhooks and of the recipe import) */
const isPrivate = createIpMatcher(["10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "198.18.0.0/15", "::1", "fc00::/7"]);

/**
 * Never allowed: link-local and other cloud metadata addresses (169.254.169.254, AWS's fd00:ec2::254, Alibaba's
 * 100.100.100.200, Azure's host agent 168.63.129.16, which every Azure machine reaches although the address looks
 * public), unspecified, multicast, reserved, the old site-local IPv6 range and tunnels to IPv4 (NAT64, 6to4, Teredo)
 */
const isBlocked = createIpMatcher([
  "0.0.0.0/8",
  "169.254.0.0/16",
  "100.100.100.200",
  "168.63.129.16",
  "fd00:ec2::254",
  "192.0.0.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
  "::/128",
  "fe80::/10",
  "fec0::/10",
  "ff00::/8",
  "64:ff9b::/96",
  "64:ff9b:1::/48",
  "2001::/32",
  "2002::/16",
]);

/** IPv4-compatible addresses (::a.b.c.d) embed an IPv4 address; the range also holds ::1, which stays private */
const isIpv4Compatible = createIpMatcher(["::/96"]);

type Reach = "public" | "private" | "blocked";

export function reachOf(address: string): Reach {
  const ip = normalizeIp(address);
  // IPv4-mapped addresses in hex form (::ffff:7f00:1) are not unwrapped by normalizeIp; refusing them is simpler than parsing them
  if (!ip || ip.startsWith("::ffff:") || isBlocked(ip) || (ip !== "::1" && isIpv4Compatible(ip))) {
    return "blocked";
  }
  return isPrivate(ip) ? "private" : "public";
}

export interface TargetPolicy {
  /** Addresses on this machine or the local network */
  allowPrivate: boolean;
  /** Plain http to addresses on the internet; webhooks insist on TLS, a page fetch does not */
  allowPublicHttp?: boolean;
}
type Policy = TargetPolicy;

const hostOf = (url: URL) => url.hostname.replace(/^\[|\]$/g, "");

function parse(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new TargetError("invalid_url", "The URL is not valid");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new TargetError("scheme_not_allowed", "Only http and https URLs work");
  }
  return url;
}

function assertReachAllowed(reaches: Reach[], policy: Policy): void {
  if (reaches.includes("blocked") || (!policy.allowPrivate && reaches.includes("private"))) {
    throw new TargetError("blocked_target", "This address is not allowed as a webhook target");
  }
}

/** The address part of the check, also run by the transport on the addresses it is about to connect to */
export function assertAddressesAllowed(addresses: readonly string[], policy: Policy): void {
  assertReachAllowed(addresses.map(reachOf), policy);
}

function assertReach(reaches: Reach[], url: URL, policy: Policy): void {
  assertReachAllowed(reaches, policy);
  // Plain http is for devices on the local network; anything on the internet needs TLS
  if (url.protocol === "http:" && reaches.includes("public") && !policy.allowPublicHttp) {
    throw new TargetError("scheme_not_allowed", "Addresses on the internet need https");
  }
}

/** The part of the check that needs no network: for URLs given as an IP address. Host names pass here and are checked when sending */
export function checkTargetOffline(raw: string, policy: Policy): void {
  const url = parse(raw);
  const host = hostOf(url);
  if (isIP(host) !== 0) {
    assertReach([reachOf(host)], url, policy);
  }
}

/**
 * The full check, run right before every delivery, for clear errors (and the scheme rule). The name is resolved again
 * when connecting, so the transport (pinnedFetch.ts) checks the addresses it really connects to as well.
 */
export async function checkTarget(raw: string, policy: Policy, lookup: Lookup = resolveHost): Promise<void> {
  const url = parse(raw);
  const host = hostOf(url);
  if (isIP(host) !== 0) {
    assertReach([reachOf(host)], url, policy);
    return;
  }
  let addresses: string[];
  try {
    addresses = await lookup(host);
  } catch {
    throw new TargetError("unresolvable", "The host name could not be resolved");
  }
  if (addresses.length === 0) {
    throw new TargetError("unresolvable", "The host name could not be resolved");
  }
  assertReach(addresses.map(reachOf), url, policy);
}
