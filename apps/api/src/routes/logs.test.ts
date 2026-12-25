import type { LogEntry } from "@risu/shared/log";
import type { TestUser } from "../test/authHelpers";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { logEntries } from "../db/schema";
import { createApiKey } from "../lib/apiKeys/apiKeys";
import { rateLimits } from "../lib/http/rateLimits";
import { createTestUser, jsonOf, request, requestWithKey } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

function boot(env: Record<string, string> = {}) {
  test = createTestContext({ RISU_SERVER_LOG_LEVEL: "debug", ...env });
  app = createApp(test.ctx);
}

beforeEach(() => boot());

afterEach(() => {
  test.cleanup();
});

const base = "/api/v1/admin/logs";

/** An admin and a user, then a clean table with known entries at known times */
async function setup() {
  const admin = await createTestUser(test.ctx, { role: "admin" });
  const user = await createTestUser(test.ctx);
  test.ctx.db.delete(logEntries).run();
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 18, 9, minute));
  const rows = [
    { time: at(0), level: "debug", area: "http", message: "GET /api/v1/recipes", fields: { status: 200 } },
    { time: at(1), level: "info", area: "auth", message: "Signed in", fields: { userId: "u1", username: "ann" } },
    { time: at(2), level: "warn", area: "auth", message: "Sign-in failed: wrong email or password", fields: { username: "ben" } },
    { time: at(3), level: "info", area: "webhooks", message: "Webhook delivered", fields: { status: 204 } },
    { time: at(4), level: "error", area: "http", message: "Unhandled error", fields: { error: { message: "100%_sure" } } },
  ] as const;
  test.ctx.db.insert(logEntries).values(rows.map((row) => ({ ...row, fields: { ...row.fields } }))).run();
  return { admin, user };
}

const list = async (who: TestUser, query = "") => {
  const response = await request(app, `${base}${query}`, { cookie: who.cookie });
  expect(response.status).toBe(200);
  return (await jsonOf(response)) as { items: LogEntry[]; total: number; page: number; pageSize: number };
};
const messagesOf = (page: { items: LogEntry[] }) => page.items.map((entry) => entry.message);

describe("access", () => {
  it("answers 401 to visitors and 403 to users and banned admins, for the list and the download", async () => {
    await setup();
    const user = await createTestUser(test.ctx);
    const banned = await createTestUser(test.ctx, { role: "admin", banned: true });
    for (const [who, status] of [[undefined, 401], [user, 403], [banned, 403]] as const) {
      for (const path of [base, `${base}/download`, `${base}/download/check`]) {
        expect((await request(app, path, { cookie: who?.cookie })).status).toBe(status);
      }
    }
  });

  it("lets an admin key with admin:read list the entries but never download them", async () => {
    const { admin } = await setup();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    const reader = createApiKey(test.ctx.db, admin.id, { name: "logs", scopes: ["admin:read"], expiresAt }).secret;
    const other = createApiKey(test.ctx.db, admin.id, { name: "recipes", scopes: ["recipes:read"] }).secret;
    expect((await requestWithKey(app, reader, base)).status).toBe(200);
    expect((await requestWithKey(app, reader, `${base}/download`)).status).toBe(403);
    const refused = await requestWithKey(app, other, base);
    expect(refused.status).toBe(403);
    expect((await jsonOf(refused)).error).toBe("insufficient_scope");
  });
});

describe("GET /admin/logs", () => {
  it("lists the entries newest first with the total", async () => {
    const { admin } = await setup();
    const page = await list(admin, "?area=auth");
    expect(page).toMatchObject({ total: 2, page: 1, pageSize: 50 });
    expect(page.items[0]).toEqual({ id: expect.any(Number), time: "2026-12-18T09:02:00.000Z", level: "warn", area: "auth", message: "Sign-in failed: wrong email or password", fields: { username: "ben" } });
    expect(messagesOf(page)).toEqual(["Sign-in failed: wrong email or password", "Signed in"]);
  });

  it("filters by level, minimum level, area and time", async () => {
    const { admin } = await setup();
    expect(messagesOf(await list(admin, "?level=info&area=auth"))).toEqual(["Signed in"]);
    expect(messagesOf(await list(admin, "?minLevel=warn&from=2026-12-18T09:00:00Z"))).toEqual(["Unhandled error", "Sign-in failed: wrong email or password"]);
    expect(messagesOf(await list(admin, "?from=2026-12-18T09:01:00Z&to=2026-12-18T09:03:00Z"))).toEqual(["Sign-in failed: wrong email or password", "Signed in"]);
  });

  it("searches the message and the details, case-insensitive, with % and _ taken literally", async () => {
    const { admin } = await setup();
    expect(messagesOf(await list(admin, "?q=WEBHOOK"))).toEqual(["Webhook delivered"]);
    expect(messagesOf(await list(admin, "?q=ben"))).toEqual(["Sign-in failed: wrong email or password"]);
    expect(messagesOf(await list(admin, `?q=${encodeURIComponent("100%_")}`))).toEqual(["Unhandled error"]);
    expect((await list(admin, `?q=${encodeURIComponent("%")}&from=2026-12-18T09:00:00Z&to=2026-12-18T10:00:00Z`)).total).toBe(1);
  });

  it("pages through the entries", async () => {
    const { admin } = await setup();
    const range = "&from=2026-12-18T09:00:00Z&to=2026-12-18T10:00:00Z";
    const second = await list(admin, `?page=2&pageSize=2${range}`);
    expect(second).toMatchObject({ total: 5, page: 2, pageSize: 2 });
    expect(messagesOf(second)).toEqual(["Sign-in failed: wrong email or password", "Signed in"]);
  });

  it("refuses unknown filters with 400", async () => {
    const { admin } = await setup();
    for (const query of ["?level=loud", "?area=kitchen", "?from=yesterday", "?pageSize=1000"]) {
      expect((await request(app, `${base}${query}`, { cookie: admin.cookie })).status).toBe(400);
    }
  });

  it("shows what the server logged, without the secrets", async () => {
    const { admin, user } = await setup();
    await request(app, "/api/auth/sign-in/email", { body: { email: user.email, password: "my secret guess" } });
    // Newest first by when it was written, so the real entry comes before the seeded ones
    const page = await list(admin, "?area=auth&minLevel=warn");
    expect(page.items[0]).toMatchObject({ message: "Sign-in failed: wrong email or password", fields: { userId: user.id } });
    expect(JSON.stringify(page)).not.toContain("my secret guess");
    expect(JSON.stringify(page)).not.toContain(user.email);
  });
});

describe("GET /admin/logs/download", () => {
  it("downloads the matching entries as NDJSON, oldest first", async () => {
    const { admin } = await setup();
    const response = await request(app, `${base}/download?area=auth`, { cookie: admin.cookie });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/x-ndjson");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="risu-logs-.+\.ndjson"$/);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const lines = (await response.text()).trim().split("\n").map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(lines).toEqual([
      { time: "2026-12-18T09:01:00.000Z", level: "info", area: "auth", message: "Signed in", fields: { userId: "u1", username: "ann" } },
      { time: "2026-12-18T09:02:00.000Z", level: "warn", area: "auth", message: "Sign-in failed: wrong email or password", fields: { username: "ben" } },
    ]);
  });

  it("downloads the console's text lines", async () => {
    const { admin } = await setup();
    const response = await request(app, `${base}/download?format=text&minLevel=error`, { cookie: admin.cookie });
    expect(response.headers.get("content-type")).toContain("text/plain");
    expect(response.headers.get("content-disposition")).toMatch(/\.log"$/);
    expect(await response.text()).toBe("2026-12-18T09:04:00.000Z ERROR http Unhandled error error={\"message\":\"100%_sure\"}\n");
  });

  it("reads a long log in batches", async () => {
    const { admin } = await setup();
    const many = Array.from({ length: 1234 }, (_, index) => ({ time: new Date(Date.UTC(2026, 11, 17, 0, 0, index)), level: "info" as const, area: "startup" as const, message: `entry ${index}`, fields: {} }));
    test.ctx.db.insert(logEntries).values(many).run();
    const text = await (await request(app, `${base}/download?area=startup&to=2026-12-18T00:00:00Z`, { cookie: admin.cookie })).text();
    const lines = text.trim().split("\n");
    expect(lines).toHaveLength(1234);
    expect(JSON.parse(lines[0]!).message).toBe("entry 0");
    expect(JSON.parse(lines.at(-1)!).message).toBe("entry 1233");
  });

  it("logs the download with the admin", async () => {
    const { admin } = await setup();
    await (await request(app, `${base}/download`, { cookie: admin.cookie })).text();
    expect(test.logs.filter((entry) => entry.area === "admin")).toEqual([expect.objectContaining({ level: "info", message: "Log entries downloaded", fields: { userId: admin.id, format: "ndjson" } })]);
  });

  it("is rate limited when rate limiting is on", async () => {
    test.cleanup();
    boot({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const { admin } = await setup();
    for (let index = 0; index < rateLimits.logDownload.max; index++) {
      await (await request(app, `${base}/download`, { cookie: admin.cookie })).text();
    }
    const refused = await request(app, `${base}/download`, { cookie: admin.cookie });
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBeTruthy();
  });
});

describe("GET /admin/logs/download/check", () => {
  it("answers 204 as often as it is asked and never to a key", async () => {
    test.cleanup();
    boot({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const { admin } = await setup();
    for (let index = 0; index <= rateLimits.logDownload.max; index++) {
      expect((await request(app, `${base}/download/check`, { cookie: admin.cookie })).status).toBe(204);
    }
    expect((await request(app, `${base}/download`, { cookie: admin.cookie })).status).toBe(200);
    const reader = createApiKey(test.ctx.db, admin.id, { name: "logs", scopes: ["admin:read"] }).secret;
    expect((await requestWithKey(app, reader, `${base}/download/check`)).status).toBe(403);
  });

  it("answers the download's 429 once the downloads are used up", async () => {
    test.cleanup();
    boot({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const { admin } = await setup();
    for (let index = 0; index < rateLimits.logDownload.max; index++) {
      await (await request(app, `${base}/download`, { cookie: admin.cookie })).text();
    }
    const refused = await request(app, `${base}/download/check`, { cookie: admin.cookie });
    expect(refused.status).toBe(429);
    expect(await jsonOf(refused)).toMatchObject({ error: "rate_limited" });
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});
