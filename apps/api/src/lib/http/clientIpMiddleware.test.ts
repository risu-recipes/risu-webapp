import type { AppEnv } from "../auth/types";
import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import { createMemoryLogger } from "../../test/memoryLogger";
import { resolveClient } from "./clientIpMiddleware";

function appWith(trustedProxies: string[]) {
  const log = createMemoryLogger();
  const app = new Hono<AppEnv>();
  app.use("*", resolveClient(trustedProxies, log));
  app.get("/", (c) => c.text(c.get("clientIp") ?? ""));
  const call = (headers: Record<string, string> = {}) => app.request("/", { headers }, { peerIp: "10.0.0.2" });
  return { log, call };
}

describe("resolveClient", () => {
  it("warns once when requests come through a proxy nobody declared, and keeps the peer address", async () => {
    const { log, call } = appWith([]);
    await call();
    expect(log.records).toEqual([]);
    expect(await (await call({ "x-forwarded-for": "203.0.113.5" })).text()).toBe("10.0.0.2");
    await call({ "x-forwarded-for": "203.0.113.6" });
    expect(log.records.filter((record) => record.level === "warn")).toEqual([expect.objectContaining({ area: "config", fields: expect.objectContaining({ peerIp: "10.0.0.2" }) })]);
    expect(log.records[0].message).toContain("RISU_SERVER_TRUSTED_PROXIES");
  });

  it("stays quiet once trusted proxies are set", async () => {
    const { log, call } = appWith(["10.0.0.2"]);
    expect(await (await call({ "x-forwarded-for": "203.0.113.5" })).text()).toBe("203.0.113.5");
    expect(log.records).toEqual([]);
  });
});
