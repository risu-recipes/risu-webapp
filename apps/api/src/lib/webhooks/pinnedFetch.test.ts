import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createPinnedFetch } from "./pinnedFetch";
import { TargetError } from "./targets";

let server: ReturnType<typeof Bun.serve>;
let seen: { host: string | null; body: string }[] = [];

beforeAll(() => {
  server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      seen.push({ host: request.headers.get("host"), body: await request.text() });
      return new Response("ignored", { status: 202 });
    },
  });
});

afterAll(() => {
  void server.stop(true);
});

const post = { method: "POST", headers: { "content-type": "application/json" }, body: "{\"event\":\"ping\"}" };

describe("createPinnedFetch", () => {
  it("connects to the vetted address and keeps the host name in the Host header", async () => {
    seen = [];
    const send = createPinnedFetch({ allowPrivate: true }, async () => ["127.0.0.1"]);
    const response = await send(`http://hooks.home.test:${server.port}/in`, post);
    expect(response.status).toBe(202);
    expect(seen).toEqual([{ host: `hooks.home.test:${server.port}`, body: post.body }]);
  });

  it("refuses a name that now points inward, before connecting", async () => {
    seen = [];
    // The check before sending saw a public address; the transport's own lookup gets the rebound one
    const send = createPinnedFetch({ allowPrivate: false }, async () => ["127.0.0.1"]);
    const error = await send(`http://rebind.test:${server.port}/in`, post).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(TargetError);
    expect((error as TargetError).code).toBe("blocked_target");
    expect(seen).toEqual([]);
  });

  it("refuses metadata addresses even when local targets are allowed, and refuses if any address is bad", async () => {
    seen = [];
    const send = createPinnedFetch({ allowPrivate: true }, async () => ["127.0.0.1", "169.254.169.254"]);
    const error = await send(`http://mixed.test:${server.port}/in`, post).catch((caught: unknown) => caught);
    expect((error as TargetError).code).toBe("blocked_target");
    expect(seen).toEqual([]);
  });

  it("reports a name that does not resolve", async () => {
    seen = [];
    const send = createPinnedFetch({ allowPrivate: true }, async () => {
      throw new Error("ENOTFOUND");
    });
    const error = await send(`http://gone.test:${server.port}/in`, post).catch((caught: unknown) => caught);
    expect((error as TargetError).code).toBe("unresolvable");
    expect(seen).toEqual([]);
  });

  it("stops at the signal", async () => {
    const send = createPinnedFetch({ allowPrivate: true }, () => new Promise(() => {}));
    const error = await send(`http://slow.test:${server.port}/in`, { ...post, signal: AbortSignal.timeout(20) }).catch((caught: unknown) => caught);
    expect((error as Error).name).toMatch(/AbortError|TimeoutError/);
  });
});
