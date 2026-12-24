import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import pkg from "../package.json";
import { createApp } from "./app";
import { closeDatabase } from "./db/connection";
import { createTestUser } from "./test/authHelpers";
import { createTestContext } from "./test/createTestContext";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

describe("GET /api/v1/health", () => {
  it("reports ok, the package version and the database state", async () => {
    const response = await createApp(test.ctx).request("/api/v1/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", version: pkg.version, database: "ok" });
  });

  it("answers 503 when the database cannot be reached", async () => {
    const app = createApp(test.ctx);
    closeDatabase(test.ctx.db);
    const response = await app.request("/api/v1/health");
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "error", database: "error" });
    // cleanup closes it again, which SQLite allows
  });

  it("answers 404 for unknown routes", async () => {
    const response = await createApp(test.ctx).request("/api/v1/nope");
    expect(response.status).toBe(404);
  });
});

describe("compression", () => {
  const get = (path: string, encoding?: string) => createApp(test.ctx).request(path, { headers: encoding ? { "Accept-Encoding": encoding } : {} });

  it("sends JSON as gzip to clients that take it, errors too, and names the encoding in Vary", async () => {
    const plain = await get("/api/v1/instance");
    expect(plain.headers.get("Content-Encoding")).toBeNull();
    expect(plain.headers.get("Vary")).toContain("Accept-Encoding");
    const zipped = await get("/api/v1/instance", "gzip, deflate, br");
    expect(zipped.headers.get("Content-Encoding")).toBe("gzip");
    expect(JSON.parse(gunzipSync(await zipped.arrayBuffer()).toString())).toEqual(await plain.json());
    expect((await get("/api/v1/me", "gzip")).headers.get("Content-Encoding")).toBe("gzip");
  });

  it("leaves it plain for clients that only take something else", async () => {
    expect((await get("/api/v1/instance", "deflate, br")).headers.get("Content-Encoding")).toBeNull();
  });

  it("leaves event streams alone", async () => {
    const user = await createTestUser(test.ctx);
    const controller = new AbortController();
    const response = await createApp(test.ctx).request("/api/v1/live", { headers: { "Accept-Encoding": "gzip", "cookie": user.cookie }, signal: controller.signal });
    expect(response.headers.get("Content-Type")).toContain("text/event-stream");
    expect(response.headers.get("Content-Encoding")).toBeNull();
    controller.abort();
  });
});
