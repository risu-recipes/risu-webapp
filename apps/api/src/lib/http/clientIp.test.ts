import { describe, expect, it } from "bun:test";
import { createIpMatcher, isIpOrCidr, normalizeIp, rateLimitSubject, resolveClientIp } from "./clientIp";

describe("isIpOrCidr", () => {
  it("accepts addresses and ranges of both families", () => {
    for (const entry of ["10.0.0.1", "10.0.0.0/8", "172.16.0.0/12", "::1", "fd00::/8", "2001:db8::/32", "10.0.0.1/32"]) {
      expect(isIpOrCidr(entry)).toBe(true);
    }
  });

  it("rejects anything else", () => {
    for (const entry of ["", "proxy.local", "10.0.0.0/33", "fd00::/129", "10.0.0.0/-1", "10.0.0.0/8/8", "10.0.0/8", "10.0.0.0/x"]) {
      expect(isIpOrCidr(entry)).toBe(false);
    }
  });
});

describe("normalizeIp", () => {
  it("unwraps IPv4-mapped addresses, drops zone ids and lowercases", () => {
    expect(normalizeIp("::ffff:10.0.0.1")).toBe("10.0.0.1");
    expect(normalizeIp("FE80::1%eth0")).toBe("fe80::1");
    expect(normalizeIp(" 1.2.3.4 ")).toBe("1.2.3.4");
  });

  it("returns undefined for non-addresses", () => {
    expect(normalizeIp("unknown")).toBeUndefined();
    expect(normalizeIp("1.2.3.4:80")).toBeUndefined();
    expect(normalizeIp(undefined)).toBeUndefined();
  });
});

describe("createIpMatcher", () => {
  const matches = createIpMatcher(["10.0.0.1", "192.168.0.0/16", "fd00::/8", "::1"]);

  it("matches single addresses and ranges, v4 and v6", () => {
    expect(matches("10.0.0.1")).toBe(true);
    expect(matches("192.168.77.3")).toBe(true);
    expect(matches("fd12:3456::9")).toBe(true);
    expect(matches("::1")).toBe(true);
  });

  it("does not match addresses outside", () => {
    expect(matches("10.0.0.2")).toBe(false);
    expect(matches("192.169.0.1")).toBe(false);
    expect(matches("2001:db8::1")).toBe(false);
    expect(matches("not an ip")).toBe(false);
  });

  it("matches an IPv4 peer reported in its IPv6-mapped form", () => {
    expect(matches("::ffff:10.0.0.1")).toBe(true);
    expect(matches("::ffff:192.168.1.1")).toBe(true);
  });

  it("matches nothing when the list is empty", () => {
    expect(createIpMatcher([])("10.0.0.1")).toBe(false);
  });

  it("refuses an invalid entry", () => {
    expect(() => createIpMatcher(["10.0.0.0/99"])).toThrow();
  });
});

describe("resolveClientIp", () => {
  const trusted = createIpMatcher(["10.0.0.0/8", "fd00::/8"]);

  it("uses the peer when it is not a trusted proxy, ignoring a spoofed header", () => {
    expect(resolveClientIp("203.0.113.9", "1.1.1.1", trusted)).toBe("203.0.113.9");
  });

  it("uses the peer when no proxy is trusted at all", () => {
    expect(resolveClientIp("10.0.0.5", "1.1.1.1", createIpMatcher([]))).toBe("10.0.0.5");
  });

  it("uses the forwarded client when the peer is a trusted proxy", () => {
    expect(resolveClientIp("10.0.0.5", "198.51.100.7", trusted)).toBe("198.51.100.7");
  });

  it("walks from the right, so addresses a client prepended do not count", () => {
    expect(resolveClientIp("10.0.0.5", "6.6.6.6, 198.51.100.7, 10.0.0.9", trusted)).toBe("198.51.100.7");
  });

  it("takes the leftmost address when every hop is trusted", () => {
    expect(resolveClientIp("10.0.0.5", "10.0.0.2, 10.0.0.9", trusted)).toBe("10.0.0.2");
  });

  it("falls back to the peer when the header is missing or broken", () => {
    expect(resolveClientIp("10.0.0.5", undefined, trusted)).toBe("10.0.0.5");
    expect(resolveClientIp("10.0.0.5", "", trusted)).toBe("10.0.0.5");
    expect(resolveClientIp("10.0.0.5", "garbage, 10.0.0.9", trusted)).toBe("10.0.0.5");
  });

  it("handles IPv6 peers and the mapped form of an IPv4 proxy", () => {
    expect(resolveClientIp("fd00::5", "2001:db8::7", trusted)).toBe("2001:db8::7");
    expect(resolveClientIp("::ffff:10.0.0.5", "198.51.100.7", trusted)).toBe("198.51.100.7");
  });

  it("returns undefined when the peer is unknown", () => {
    expect(resolveClientIp(undefined, "1.1.1.1", trusted)).toBeUndefined();
  });
});

describe("rateLimitSubject", () => {
  it("keeps IPv4 addresses and groups IPv6 addresses by /64", () => {
    expect(rateLimitSubject("203.0.113.7")).toBe("203.0.113.7");
    expect(rateLimitSubject("2001:db8:1:2::1")).toBe("2001:db8:1:2::/64");
    expect(rateLimitSubject("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(rateLimitSubject("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(rateLimitSubject("::1")).toBe("0:0:0:0::/64");
  });
});
