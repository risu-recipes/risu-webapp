import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import pkg from "../package.json";
import { createApp } from "./app";
import { closeDatabase } from "./db/connection";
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
