import { describe, expect, it } from "bun:test";
import { checkTarget, checkTargetOffline, reachOf } from "./targets";

const publicHost = async () => ["93.184.216.34"];
const lookupOf = (...addresses: string[]) => async () => addresses;
const failingLookup = async (): Promise<string[]> => {
  throw new Error("ENOTFOUND");
};
const local = { allowPrivate: true };
const strict = { allowPrivate: false };

async function code(run: () => Promise<void> | void): Promise<string | undefined> {
  try {
    await run();
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
}

describe("reachOf", () => {
  it.each([
    ["93.184.216.34", "public"],
    ["2606:2800:220:1::1", "public"],
    ["10.1.2.3", "private"],
    ["172.16.0.1", "private"],
    ["192.168.1.5", "private"],
    ["127.0.0.1", "private"],
    ["::1", "private"],
    ["fd00::1", "private"],
    ["169.254.169.254", "blocked"],
    ["fe80::1", "blocked"],
    ["0.0.0.0", "blocked"],
    ["::", "blocked"],
    ["224.0.0.1", "blocked"],
    ["::ffff:127.0.0.1", "private"],
    ["::ffff:7f00:1", "blocked"],
    ["64:ff9b::7f00:1", "blocked"],
    ["100.64.0.1", "private"],
    ["100.100.100.200", "blocked"],
    ["fd00:ec2::254", "blocked"],
    ["::7f00:1", "blocked"],
    ["::127.0.0.1", "blocked"],
    ["::a00:1", "blocked"],
    ["64:ff9b:1::a00:1", "blocked"],
    ["2001:0:4136:e378:8000:63bf:3fff:fdd2", "blocked"],
    ["2001:db8::1", "public"],
    ["168.63.129.16", "blocked"],
    ["::ffff:168.63.129.16", "blocked"],
    ["168.63.129.15", "public"],
    ["168.63.129.17", "public"],
    ["fec0::1", "blocked"],
    ["feff:ffff::1", "blocked"],
  ])("%s is %s", (address, reach) => {
    expect(reachOf(address)).toBe(reach as ReturnType<typeof reachOf>);
  });
});

describe("checkTarget", () => {
  it("lets https URLs to public addresses through", async () => {
    await checkTarget("https://example.com/hook", strict, publicHost);
    await checkTarget("https://93.184.216.34/hook", strict);
  });

  it("refuses IP literals that are private, loopback or link-local", async () => {
    for (const url of ["https://127.0.0.1/x", "https://10.0.0.1/x", "https://[::1]/x", "https://[fd00::1]/x", "https://169.254.169.254/latest/meta-data", "https://[::ffff:7f00:1]/x"]) {
      expect(await code(() => checkTarget(url, strict))).toBe("blocked_target");
    }
  });

  it("refuses names that resolve to private addresses, and when only one of several does", async () => {
    expect(await code(() => checkTarget("https://internal.example.com", strict, lookupOf("192.168.1.5")))).toBe("blocked_target");
    expect(await code(() => checkTarget("https://rebind.example.com", strict, lookupOf("93.184.216.34", "127.0.0.1")))).toBe("blocked_target");
  });

  it("allows local targets only with the switch, link-local never", async () => {
    await checkTarget("http://homeassistant.local:8123/hook", local, lookupOf("192.168.1.5"));
    await checkTarget("https://127.0.0.1/x", local);
    expect(await code(() => checkTarget("https://169.254.169.254/x", local))).toBe("blocked_target");
    expect(await code(() => checkTarget("https://metadata.example.com/x", local, lookupOf("169.254.169.254")))).toBe("blocked_target");
    for (const url of ["http://100.100.100.200/latest/meta-data", "http://[fd00:ec2::254]/latest/meta-data", "http://[::7f00:1]/x", "http://[64:ff9b:1::7f00:1]/x"]) {
      expect(await code(() => checkTarget(url, local))).toBe("blocked_target");
    }
  });

  it("refuses IPv6 forms of IPv4 addresses without local targets", async () => {
    for (const url of ["https://[::7f00:1]/x", "https://[::a00:1]/x", "https://[64:ff9b:1::a00:1]/x", "https://[2001:0:4136:e378:8000:63bf:3fff:fdd2]/x"]) {
      expect(await code(() => checkTarget(url, strict))).toBe("blocked_target");
    }
    expect(await code(() => checkTarget("https://v6.example.com", strict, lookupOf("::7f00:1")))).toBe("blocked_target");
  });

  it("wants https for addresses on the internet", async () => {
    expect(await code(() => checkTarget("http://example.com/x", local, publicHost))).toBe("scheme_not_allowed");
    expect(await code(() => checkTarget("http://93.184.216.34/x", local))).toBe("scheme_not_allowed");
  });

  it("rejects bad URLs, other schemes and names that do not resolve", async () => {
    expect(await code(() => checkTarget("not a url", local))).toBe("invalid_url");
    expect(await code(() => checkTarget("ftp://example.com", local))).toBe("scheme_not_allowed");
    expect(await code(() => checkTarget("https://nowhere.example.com", local, failingLookup))).toBe("unresolvable");
    expect(await code(() => checkTarget("https://empty.example.com", local, lookupOf()))).toBe("unresolvable");
  });
});

describe("checkTargetOffline", () => {
  it("only judges IP literals", () => {
    expect(() => checkTargetOffline("https://internal.example.com", strict)).not.toThrow();
    expect(() => checkTargetOffline("https://10.0.0.1", strict)).toThrow();
    expect(() => checkTargetOffline("https://10.0.0.1", local)).not.toThrow();
  });
});

describe("plain http to the internet", () => {
  it("needs allowPublicHttp, which a page fetch sets and webhooks do not", async () => {
    expect(await code(() => checkTarget("http://example.test/x", strict, publicHost))).toBe("scheme_not_allowed");
    expect(await code(() => checkTarget("http://example.test/x", { allowPrivate: false, allowPublicHttp: true }, publicHost))).toBeUndefined();
    await expect(code(() => checkTargetOffline("http://93.184.216.34/", { allowPrivate: false, allowPublicHttp: true }))).resolves.toBeUndefined();
  });

  it("still blocks metadata addresses with it", async () => {
    expect(await code(() => checkTarget("http://169.254.169.254/", { allowPrivate: true, allowPublicHttp: true }, publicHost))).toBe("blocked_target");
    // Azure's host agent has an address outside every private range and speaks plain http
    for (const url of ["http://168.63.129.16/machine?comp=goalstate", "http://[fec0::1]/x"]) {
      expect(await code(() => checkTarget(url, { allowPrivate: true, allowPublicHttp: true }, publicHost))).toBe("blocked_target");
    }
    expect(await code(() => checkTarget("http://agent.example.com/", { allowPrivate: true, allowPublicHttp: true }, lookupOf("168.63.129.16")))).toBe("blocked_target");
  });
});
