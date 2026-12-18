import { BlockList, isIP } from "node:net";

const mappedV4Prefix = "::ffff:";

/** An IP in canonical-enough form for comparing: no zone id, IPv4-mapped IPv6 turned into plain IPv4; undefined if it is no IP */
export function normalizeIp(raw: string | null | undefined): string | undefined {
  const trimmed = raw?.trim().replace(/%.*$/, "");
  if (!trimmed || isIP(trimmed) === 0) {
    return undefined;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith(mappedV4Prefix) && isIP(lower.slice(mappedV4Prefix.length)) === 4) {
    return lower.slice(mappedV4Prefix.length);
  }
  return lower;
}

/** Parses "10.0.0.1", "10.0.0.0/8", "fd00::/8"; undefined for anything else */
function parseEntry(entry: string): { address: string; prefix?: number; family: "ipv4" | "ipv6" } | undefined {
  const [address, prefixText, ...rest] = entry.trim().split("/");
  const family = isIP(address ?? "");
  if (rest.length > 0 || family === 0) {
    return undefined;
  }
  if (prefixText === undefined) {
    return { address: address!, family: family === 4 ? "ipv4" : "ipv6" };
  }
  const prefix = Number(prefixText);
  const max = family === 4 ? 32 : 128;
  return /^\d+$/.test(prefixText) && prefix <= max ? { address: address!, prefix, family: family === 4 ? "ipv4" : "ipv6" } : undefined;
}

export function isIpOrCidr(entry: string): boolean {
  return parseEntry(entry) !== undefined;
}

/** A check for "is this address one of the listed IPs or inside one of the listed ranges" */
export function createIpMatcher(entries: readonly string[]): (ip: string) => boolean {
  const list = new BlockList();
  for (const entry of entries) {
    const parsed = parseEntry(entry);
    if (!parsed) {
      throw new Error(`"${entry}" is not an IP address or CIDR range`);
    }
    if (parsed.prefix === undefined) {
      list.addAddress(parsed.address, parsed.family);
    } else {
      list.addSubnet(parsed.address, parsed.prefix, parsed.family);
    }
  }
  return (ip) => {
    const normalized = normalizeIp(ip);
    return normalized !== undefined && list.check(normalized, isIP(normalized) === 4 ? "ipv4" : "ipv6");
  };
}

/**
 * The address of the client. `X-Forwarded-For` only counts when the direct peer is a trusted proxy;
 * then the chain is walked from the right and the first address that is not a trusted proxy is the client.
 */
export function resolveClientIp(peer: string | undefined, forwardedFor: string | null | undefined, isTrustedProxy: (ip: string) => boolean): string | undefined {
  const peerIp = normalizeIp(peer);
  if (!peerIp || !forwardedFor || !isTrustedProxy(peerIp)) {
    return peerIp;
  }
  const chain = forwardedFor.split(",");
  for (let index = chain.length - 1; index >= 0; index--) {
    const hop = normalizeIp(chain[index]);
    // A broken entry means the header cannot be relied on
    if (!hop) {
      return peerIp;
    }
    if (!isTrustedProxy(hop) || index === 0) {
      return hop;
    }
  }
  return peerIp;
}

/**
 * The part of an address that rate limits count: the whole IPv4 address, or the /64 of an IPv6 one
 * (one household or server usually gets a whole /64 and could rotate through it, as Better Auth assumes too)
 */
export function rateLimitSubject(ip: string): string {
  if (isIP(ip) !== 6) {
    return ip;
  }
  const [head = "", tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = ip.includes("::") ? (tail ? tail.split(":") : []) : [];
  const groups = ip.includes("::") ? [...left, ...Array.from<string>({ length: 8 - left.length - right.length }).fill("0"), ...right] : left;
  return `${groups.slice(0, 4).map((group) => Number.parseInt(group, 16).toString(16)).join(":")}::/64`;
}
