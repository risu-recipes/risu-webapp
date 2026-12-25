import type { AddressInfo } from "node:net";
import { createServer } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { createPinnedFetch, createPinnedGet } from "./pinnedFetch";
import { TargetError } from "./targets";

let server: ReturnType<typeof Bun.serve>;
let seen: { host: string | null; body: string }[] = [];

beforeAll(() => {
  server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (path === "/page") {
        return new Response("<html>plain</html>", { headers: { "content-type": "text/html" } });
      }
      if (path === "/gzip") {
        return new Response(gzipSync("<html>zipped</html>"), { headers: { "content-type": "text/html", "content-encoding": "gzip" } });
      }
      if (path === "/exotic") {
        return new Response("x", { headers: { "content-encoding": "zstd" } });
      }
      if (path === "/redirect") {
        return new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } });
      }
      seen.push({ host: request.headers.get("host"), body: await request.text() });
      return new Response("ignored", { status: 202 });
    },
  });
});

afterAll(() => {
  void server.stop(true);
});

/** A server that answers every connection with one raw status line, as no HTTP library would send it */
async function withRawAnswer<T>(statusLine: string, run: (port: number) => Promise<T>): Promise<T> {
  const raw = createServer((socket) => {
    socket.on("error", () => {});
    socket.once("data", () => socket.end(`${statusLine}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`));
  });
  await new Promise<void>((resolve) => raw.listen(0, "127.0.0.1", resolve));
  try {
    return await run((raw.address() as AddressInfo).port);
  } finally {
    raw.close();
  }
}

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

  it("fails the delivery for a status that is not an HTTP status, instead of throwing where nobody catches it", async () => {
    for (const line of ["HTTP/1.1 999 Request denied", "HTTP/1.1 600 No", "HTTP/1.1 000 No"]) {
      const error = await withRawAnswer(line, (port) => createPinnedFetch({ allowPrivate: true }, async () => ["127.0.0.1"])(`http://odd.test:${port}/in`, post)).catch((caught: unknown) => caught);
      // Refused by the HTTP client itself or by building the answer, depending on the Bun version: either way it is a failed request
      expect(error).toBeInstanceOf(Error);
    }
  });
});

describe("createPinnedGet", () => {
  const headers = { "user-agent": "Risu/test" };

  it("returns status, headers and the body of a page, with the name kept for Host", async () => {
    const get = createPinnedGet({ allowPrivate: true }, async () => ["127.0.0.1"]);
    const response = await get(`http://pages.home.test:${server.port}/page`, { headers });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/html");
    expect(await response.text()).toBe("<html>plain</html>");
  });

  it("decodes a gzipped body", async () => {
    const get = createPinnedGet({ allowPrivate: true }, async () => ["127.0.0.1"]);
    expect(await (await get(`http://pages.home.test:${server.port}/gzip`, { headers })).text()).toBe("<html>zipped</html>");
  });

  it("refuses an encoding it cannot decode", async () => {
    const get = createPinnedGet({ allowPrivate: true }, async () => ["127.0.0.1"]);
    await expect(get(`http://pages.home.test:${server.port}/exotic`, { headers })).rejects.toThrow("content encoding");
  });

  it("does not follow a redirect, it hands it back", async () => {
    const get = createPinnedGet({ allowPrivate: true }, async () => ["127.0.0.1"]);
    const response = await get(`http://pages.home.test:${server.port}/redirect`, { headers });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("http://169.254.169.254/");
  });

  it("fails the request for a status that is not an HTTP status", async () => {
    for (const line of ["HTTP/1.1 999 Request denied", "HTTP/1.1 600 No", "HTTP/1.1 000 No"]) {
      const error = await withRawAnswer(line, (port) => createPinnedGet({ allowPrivate: true }, async () => ["127.0.0.1"])(`http://odd.test:${port}/page`, { headers })).catch((caught: unknown) => caught);
      // Refused by the HTTP client itself or by building the answer, depending on the Bun version: either way it is a failed request
      expect(error).toBeInstanceOf(Error);
    }
  });

  it("connects only to vetted addresses, also when the name now points inward", async () => {
    const get = createPinnedGet({ allowPrivate: false }, async () => ["127.0.0.1"]);
    const error = await get(`http://rebind.test:${server.port}/page`, { headers }).catch((caught: unknown) => caught);
    expect((error as TargetError).code).toBe("blocked_target");
    const metadata = createPinnedGet({ allowPrivate: true }, async () => ["169.254.169.254"]);
    expect(((await metadata(`http://meta.test:${server.port}/page`, { headers }).catch((caught: unknown) => caught)) as TargetError).code).toBe("blocked_target");
  });
});
