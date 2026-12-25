import { householdTopic, instanceTopic, userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { HTTPException } from "hono/http-exception";
import { createApp } from "../app";
import { oauthClients, oauthGrants } from "../db/schema";
import { createApiKey } from "../lib/apiKeys/apiKeys";
import { hashToken } from "../lib/crypto/tokens";
import { writeStored } from "../lib/instance/storedValue";
import { createLive } from "../lib/live/live";
import { appVersion } from "../lib/version";
import { cookieOf, createTestUser, jsonOf, request, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { createHousehold } from "../test/householdHelpers";
import { restoreClock, tick } from "../test/timing";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

function appWith(live: Parameters<typeof createLive>[0] = {}) {
  const liveService = createLive({ heartbeatMs: 20, ...live });
  return { app: createApp({ ...test.ctx, live: liveService }), live: liveService };
}

/** Reads from the stream until the text contains `needle` */
async function readUntil(reader: { read: () => Promise<{ done: boolean; value?: Uint8Array }> }, needle: string): Promise<string> {
  const decoder = new TextDecoder();
  let text = "";
  while (!text.includes(needle)) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    text += decoder.decode(value);
  }
  return text;
}

async function waitFor(condition: () => boolean) {
  for (let i = 0; i < 100 && !condition(); i++) {
    await Bun.sleep(5);
  }
  expect(condition()).toBe(true);
}

describe("GET /api/v1/live", () => {
  it("leaves no connection open after a HEAD request, which runs the same route", async () => {
    const { app, live } = appWith();
    expect((await app.request("/api/v1/live", { method: "HEAD" })).status).toBe(200);
    await waitFor(() => live.hub.connectionCount === 0);
  });

  it("streams as SSE and starts with a hello and a retry hint", async () => {
    const { app } = appWith();
    const controller = new AbortController();
    const response = await app.request("/api/v1/live", { signal: controller.signal });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(response.headers.get("cache-control")).toContain("no-cache");
    expect(response.headers.get("x-accel-buffering")).toBe("no");

    const text = await readUntil(response.body!.getReader(), "\n\n");
    expect(text).toContain("event: hello");
    expect(text).toContain("retry: 3000");
    expect(text).toContain("\"topics\":[\"public\"]");
    expect(text).toContain(`"version":"${appVersion}"`);
    controller.abort();
  });

  it("says when a backup last replaced the database, so open apps load everything again", async () => {
    const helloOf = async () => {
      const reader = (await appWith().app.request("/api/v1/live")).body!.getReader();
      const text = await readUntil(reader, "\n\n");
      await reader.cancel();
      return text;
    };
    expect(await helloOf()).toContain("\"restoredAt\":null");
    writeStored(test.ctx, "restoredAt", "2026-12-24T10:00:00.000Z");
    expect(await helloOf()).toContain("\"restoredAt\":\"2026-12-24T10:00:00.000Z\"");
  });

  it("forwards published events with id and type, in order", async () => {
    const { app, live } = appWith();
    const controller = new AbortController();
    const response = await app.request("/api/v1/live", { signal: controller.signal });
    const reader = response.body!.getReader();
    await readUntil(reader, "event: hello");

    live.hub.publish("public", "changed", { resource: "shoppingList" });
    live.hub.publish("public", "changed", { resource: "mealPlan" });
    const text = await readUntil(reader, "mealPlan");
    expect(text).toMatch(/event: changed\ndata: .*"shoppingList".*\nid: \d+\n/);
    expect(text.indexOf("shoppingList")).toBeLessThan(text.indexOf("mealPlan"));
    controller.abort();
  });

  it("numbers events per connection, so other topics' traffic does not show", async () => {
    const { app, live } = appWith();
    const response = await app.request("/api/v1/live");
    const reader = response.body!.getReader();
    await readUntil(reader, "event: hello");

    live.hub.publish("user:someone-else", "changed", { resource: "shoppingList" });
    live.hub.publish("user:someone-else", "changed", { resource: "shoppingList" });
    live.hub.publish("public", "changed", { resource: "mealPlan" });
    const text = await readUntil(reader, "mealPlan");
    expect(text).toMatch(/"id":"1"/);
    expect(text).toMatch(/\nid: 1\n/);
    await reader.cancel();
  });

  it("does not forward events of topics it does not listen to", async () => {
    const { app, live } = appWith();
    const controller = new AbortController();
    const response = await app.request("/api/v1/live", { signal: controller.signal });
    const reader = response.body!.getReader();
    await readUntil(reader, "event: hello");

    live.hub.publish("household:1", "changed", { resource: "recipe", id: "secret" });
    const text = await readUntil(reader, "event: ping");
    expect(text).not.toContain("secret");
    controller.abort();
  });

  it("sends heartbeats a browser can see", async () => {
    const { app } = appWith();
    const controller = new AbortController();
    const response = await app.request("/api/v1/live", { signal: controller.signal });
    const text = await readUntil(response.body!.getReader(), "\"type\":\"ping\"");
    expect(text).toContain("event: ping");
    controller.abort();
  });

  it("removes the subscription when the client disconnects", async () => {
    const { app, live } = appWith();
    const controller = new AbortController();
    const response = await app.request("/api/v1/live", { signal: controller.signal });
    const reader = response.body!.getReader();
    await readUntil(reader, "event: hello");
    expect(live.hub.connectionCount).toBe(1);

    controller.abort();
    await reader.cancel().catch(() => {});
    await waitFor(() => live.hub.connectionCount === 0);
  });

  it("ends the stream when the hub closes", async () => {
    const { app, live } = appWith();
    const response = await app.request("/api/v1/live");
    const reader = response.body!.getReader();
    await readUntil(reader, "event: hello");

    live.hub.close();
    const decoder = new TextDecoder();
    let finished = false;
    for (let i = 0; i < 50 && !finished; i++) {
      const { done, value } = await reader.read();
      finished = done;
      void decoder.decode(value);
    }
    expect(finished).toBe(true);
  });

  it("answers 403 when the resolver returns no topics", async () => {
    const { app } = appWith({ resolveTopics: () => ({ topics: [] }) });
    expect((await app.request("/api/v1/live")).status).toBe(403);
  });

  it("lets the resolver refuse a request, which is where auth plugs in", async () => {
    const { app } = appWith({
      resolveTopics: () => {
        throw new HTTPException(401, { message: "Sign in first" });
      },
    });
    expect((await app.request("/api/v1/live")).status).toBe(401);
  });

  it("answers 400 for more topics than a connection may have", async () => {
    const topics = Array.from({ length: 21 }, (_, i) => `t${i}`);
    const { app } = appWith({ resolveTopics: () => ({ topics }) });
    expect((await app.request("/api/v1/live")).status).toBe(400);
  });

  it("answers 503 when the server holds as many connections as it may", async () => {
    const { app } = appWith();
    const full = createApp({ ...test.ctx, live: createLive({ heartbeatMs: 20 }, undefined, { total: 1 }) });
    const first = new AbortController();
    expect((await full.request("/api/v1/live", { signal: first.signal })).status).toBe(200);
    const refused = await full.request("/api/v1/live");
    expect(refused.status).toBe(503);
    expect(await jsonOf(refused)).toEqual({ error: "server_busy", message: "Too many live connections right now, try again later" });
    first.abort();
    expect((await app.request("/api/v1/live")).status).toBe(200);
  });

  it("hands the viewer that loadSession found to the resolver", async () => {
    const { cookie, id } = await createTestUser(test.ctx);
    let seen: string | undefined;
    const { app } = appWith({
      resolveTopics: (viewer) => {
        seen = viewer.user?.id;
        return { topics: ["public"] };
      },
    });
    const controller = new AbortController();
    await app.request("/api/v1/live", { headers: { cookie }, signal: controller.signal });
    controller.abort();
    expect(seen).toBe(id);
  });
});

describe("GET /api/v1/live with the app's own topic resolver", () => {
  async function connect(cookie?: string, headers: Record<string, string> = {}) {
    const controller = new AbortController();
    const app = createApp({ ...test.ctx, live: { ...test.ctx.live, heartbeatMs: 20 } });
    const response = await app.request("/api/v1/live", { headers: { ...(cookie ? { cookie } : {}), ...headers }, signal: controller.signal });
    return { response, controller };
  }

  it("ends a user's oldest connection when they open more than 20", async () => {
    const { cookie } = await createTestUser(test.ctx);
    const app = createApp({ ...test.ctx, live: { ...test.ctx.live, heartbeatMs: 20 } });
    const controllers: AbortController[] = [];
    const readers: Array<{ read: () => Promise<{ done: boolean; value?: Uint8Array }> }> = [];
    for (let i = 0; i < 21; i++) {
      const controller = new AbortController();
      controllers.push(controller);
      const response = await app.request("/api/v1/live", { headers: { cookie }, signal: controller.signal });
      expect(response.status).toBe(200);
      readers.push(response.body!.getReader());
      await readUntil(readers[i]!, "hello");
    }
    expect(test.ctx.live.hub.connectionCount).toBe(20);
    // The first stream was ended by the server
    let done = false;
    while (!done) {
      done = (await readers[0]!.read()).done;
    }
    expect(done).toBe(true);
    controllers.forEach((controller) => controller.abort());
  });

  const connectWithKey = (secret: string) => connect(undefined, { authorization: `Bearer ${secret}` });

  it("answers 401 to visitors", async () => {
    const { response, controller } = await connect();
    expect(response.status).toBe(401);
    expect(await jsonOf(response)).toMatchObject({ error: "unauthorized" });
    controller.abort();
  });

  it("looks the session up once per connection", async () => {
    const { cookie } = await createTestUser(test.ctx);
    const getSession = spyOn(test.ctx.auth.api, "getSession");
    const { response, controller } = await connect(cookie);
    expect(response.status).toBe(200);
    controller.abort();
    expect(getSession).toHaveBeenCalledTimes(1);
    getSession.mockRestore();
  });

  it("answers 403 to banned users", async () => {
    await createTestUser(test.ctx);
    const { cookie } = await createTestUser(test.ctx, { banned: true });
    const { response, controller } = await connect(cookie);
    expect(response.status).toBe(403);
    controller.abort();
  });

  it("listens to the user's own and the instance topic when they have no household", async () => {
    const { id, cookie } = await createTestUser(test.ctx);
    const { response, controller } = await connect(cookie);
    expect(response.status).toBe(200);
    const text = await readUntil(response.body!.getReader(), "\n\n");
    expect(text).toContain(`"topics":["${userTopic(id)}","${instanceTopic}"]`);
    controller.abort();
  });

  it("adds the household topic for household members", async () => {
    const manager = await createTestUser(test.ctx);
    const member = await createTestUser(test.ctx);
    const outsider = await createTestUser(test.ctx);
    createHousehold(test.ctx, [manager, member], "h1");

    const memberStream = await connect(member.cookie);
    const text = await readUntil(memberStream.response.body!.getReader(), "\n\n");
    expect(text).toContain(`"topics":["${userTopic(member.id)}","${householdTopic("h1")}","${instanceTopic}"]`);
    memberStream.controller.abort();

    const outsiderStream = await connect(outsider.cookie);
    const outsiderText = await readUntil(outsiderStream.response.body!.getReader(), "\n\n");
    expect(outsiderText).not.toContain("household:");
    outsiderStream.controller.abort();
  });

  it("only delivers events of the user's topics", async () => {
    const mine = await createTestUser(test.ctx);
    const { response, controller } = await connect(mine.cookie);
    const reader = response.body!.getReader();
    await readUntil(reader, "event: hello");

    test.ctx.live.hub.publish("user:someone-else", "changed", { resource: "recipe", id: "secret" });
    test.ctx.live.hub.publish(userTopic(mine.id), "changed", { resource: "recipe", id: "mine" });
    const text = await readUntil(reader, "mine");
    expect(text).toContain("mine");
    expect(text).not.toContain("secret");
    controller.abort();
  });

  it("gives an API key only the events its scopes can read", async () => {
    const user = await createTestUser(test.ctx);
    const { secret } = createApiKey(test.ctx.db, user.id, { name: "Home Assistant", scopes: ["shopping_list:read"] });
    const { response, controller } = await connectWithKey(secret);
    expect(response.status).toBe(200);
    const reader = response.body!.getReader();
    const hello = await readUntil(reader, "\n\n");
    expect(hello).toContain(`"topics":["${userTopic(user.id)}"]`);

    test.ctx.live.hub.publish(userTopic(user.id), "changed", { resource: "recipe", id: "r1" });
    test.ctx.live.hub.publish(userTopic(user.id), "changed", { resource: "notifications", unread: 4 });
    test.ctx.live.hub.publish(userTopic(user.id), "changed", { resource: "mealPlan", version: 2 });
    test.ctx.live.hub.publish(userTopic(user.id), "changed", { resource: "shoppingList", version: 7 });
    const text = await readUntil(reader, "shoppingList");
    expect(text).toContain("\"version\":7");
    expect(text).not.toContain("\"recipe\"");
    expect(text).not.toContain("unread");
    expect(text).not.toContain("mealPlan");
    controller.abort();
  });

  it("sends the unread count to a key with notifications:read", async () => {
    const user = await createTestUser(test.ctx);
    const { secret } = createApiKey(test.ctx.db, user.id, { name: "Badge", scopes: ["notifications:read"] });
    const { response, controller } = await connectWithKey(secret);
    const reader = response.body!.getReader();
    await readUntil(reader, "event: hello");
    test.ctx.live.hub.publish(userTopic(user.id), "changed", { resource: "notifications", unread: 4 });
    expect(await readUntil(reader, "unread")).toContain("\"unread\":4");
    controller.abort();
  });

  it("refuses a key whose scopes read nothing the stream carries", async () => {
    const user = await createTestUser(test.ctx);
    const { secret } = createApiKey(test.ctx.db, user.id, { name: "Profile", scopes: ["profile:read"] });
    const { response, controller } = await connectWithKey(secret);
    expect(response.status).toBe(403);
    controller.abort();
  });
});

describe("GET /api/v1/live ends when access changes", () => {
  function appOf() {
    return createApp({ ...test.ctx, live: { ...test.ctx.live, heartbeatMs: 20 } });
  }

  async function open(app: ReturnType<typeof appOf>, headers: Record<string, string>) {
    const response = await app.request("/api/v1/live", { headers });
    expect(response.status).toBe(200);
    const reader = response.body!.getReader();
    await readUntil(reader, "event: hello");
    return reader;
  }

  /** Whether the stream finishes on its own; heartbeats keep coming while it stays open */
  async function ends(reader: Awaited<ReturnType<typeof open>>): Promise<boolean> {
    for (let i = 0; i < 20; i++) {
      const { done } = await reader.read();
      if (done) {
        return true;
      }
    }
    await reader.cancel();
    return false;
  }

  it("ends a member's streams when the manager removes them from the household", async () => {
    const manager = await createTestUser(test.ctx);
    const member = await createTestUser(test.ctx);
    createHousehold(test.ctx, [manager, member], "h1");
    const app = appOf();
    const { secret } = createApiKey(test.ctx.db, member.id, { name: "Script", scopes: ["shopping_list:read"] });
    const memberPhone = await open(app, { cookie: member.cookie });
    const memberScript = await open(app, { authorization: `Bearer ${secret}` });
    const managerPhone = await open(app, { cookie: manager.cookie });

    expect((await request(app, `/api/v1/household/members/${member.id}`, { method: "DELETE", cookie: manager.cookie })).status).toBe(200);
    expect(await ends(memberPhone)).toBe(true);
    expect(await ends(memberScript)).toBe(true);
    expect(await ends(managerPhone)).toBe(false);
  });

  it("ends the stream of a session that signs out, and only that one", async () => {
    const user = await createTestUser(test.ctx);
    const app = appOf();
    const second = cookieOf((await test.ctx.auth.api.signInEmail({ body: { email: user.email, password: testPassword }, returnHeaders: true })).headers);
    const first = await open(app, { cookie: user.cookie });
    const other = await open(app, { cookie: second });
    expect((await request(app, "/api/auth/sign-out", { method: "POST", body: {}, cookie: user.cookie })).status).toBe(200);
    expect(await ends(first)).toBe(true);
    expect(await ends(other)).toBe(false);
  });

  it("ends every stream of a banned user, keys included", async () => {
    const admin = await createTestUser(test.ctx);
    const user = await createTestUser(test.ctx);
    const app = appOf();
    const { secret } = createApiKey(test.ctx.db, user.id, { name: "Script", scopes: ["recipes:read"] });
    const phone = await open(app, { cookie: user.cookie });
    const script = await open(app, { authorization: `Bearer ${secret}` });
    expect((await request(app, `/api/v1/admin/users/${user.id}/ban`, { body: { reason: "Spam" }, cookie: admin.cookie })).status).toBe(200);
    expect(await ends(phone)).toBe(true);
    expect(await ends(script)).toBe(true);
  });

  it("ends the streams of sessions an admin revokes", async () => {
    const admin = await createTestUser(test.ctx);
    const user = await createTestUser(test.ctx);
    const app = appOf();
    const phone = await open(app, { cookie: user.cookie });
    expect((await request(app, `/api/v1/admin/users/${user.id}/revoke-sessions`, { body: {}, cookie: admin.cookie })).status).toBe(204);
    expect(await ends(phone)).toBe(true);
  });

  it("ends the stream of a key that is revoked", async () => {
    const user = await createTestUser(test.ctx);
    const app = appOf();
    const created = createApiKey(test.ctx.db, user.id, { name: "Script", scopes: ["recipes:read"] });
    const script = await open(app, { authorization: `Bearer ${created.secret}` });
    const phone = await open(app, { cookie: user.cookie });
    expect((await request(app, `/api/v1/api-keys/${created.key.id}`, { method: "DELETE", cookie: user.cookie })).status).toBe(204);
    expect(await ends(script)).toBe(true);
    expect(await ends(phone)).toBe(false);
  });

  it("ends the streams of a key and a session that expire", async () => {
    const user = await createTestUser(test.ctx);
    const app = appOf();
    const { secret } = createApiKey(test.ctx.db, user.id, { name: "Script", scopes: ["recipes:read"], expiresAt: new Date(Date.now() + 60_000).toISOString() });
    const script = await open(app, { authorization: `Bearer ${secret}` });
    const phone = await open(app, { cookie: user.cookie });
    try {
      tick(61_000);
      expect(await ends(script)).toBe(true);
      expect(await ends(phone)).toBe(false);
      const other = await open(app, { cookie: user.cookie });
      tick(90 * 24 * 60 * 60 * 1000);
      expect(await ends(other)).toBe(true);
    } finally {
      restoreClock();
    }
  });

  it("is closed to the access token of a connected AI, which only works at the MCP endpoint", async () => {
    const user = await createTestUser(test.ctx);
    const app = appOf();
    test.ctx.db.insert(oauthClients).values({ id: "c1", name: "Claude", redirectUris: ["https://claude.ai/cb"] }).run();
    test.ctx.db
      .insert(oauthGrants)
      .values({ userId: user.id, clientId: "c1", scopes: ["recipes:read"], accessTokenHash: hashToken("risu_at_live"), accessTokenExpiresAt: new Date(Date.now() + 60_000), refreshTokenHash: hashToken("risu_rt_live"), redirectUri: "https://claude.ai/cb" })
      .run();
    expect((await request(app, "/api/v1/live", { headers: { authorization: "Bearer risu_at_live" } })).status).toBe(401);
  });
});
