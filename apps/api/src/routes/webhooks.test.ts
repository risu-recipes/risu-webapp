import type { CreatedWebhook, Webhook, WebhookDelivery, WebhookDetail, WebhookPayload, WebhookRecipe } from "@risu/shared/webhook";
import type { TestUser } from "../test/authHelpers";
import { maxWebhookRecipes, webhookHeaders } from "@risu/shared/webhook";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { apiKeys, notifications, user as userTable, webhookDeliveries, webhooks } from "../db/schema";
import { createApiKey } from "../lib/apiKeys/apiKeys";
import { deleteAccount } from "../lib/auth/account/accounts";
import { emitRecipeEvents } from "../lib/webhooks/events";
import { disableAfterFailures, maxAttempts, retryDelaysSeconds } from "../lib/webhooks/outcome";
import { call, createPublicRecipe, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, request, requestWithKey, testOrigin } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { pngOf } from "../test/images";
import { flush } from "../test/timing";
import { verifySignature } from "../test/verifySignature";

interface Sent {
  url: string;
  headers: Record<string, string>;
  body: string;
  redirect: RequestInit["redirect"];
}

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;
let clock: Date;
let sent: Sent[];
let answer: (url: string) => Response | Promise<Response>;
let addresses: Record<string, string[]>;

const fakeFetch = (async (url: string, init: RequestInit) => {
  sent.push({ url, headers: init.headers as Record<string, string>, body: init.body as string, redirect: init.redirect });
  return answer(url);
}) as unknown as typeof fetch;

function boot(env: Record<string, string> = {}) {
  test?.cleanup();
  test = createTestContext(env, {
    fetch: fakeFetch,
    now: () => clock,
    lookup: async (host) => {
      const found = addresses[host];
      if (!found) {
        throw new Error("ENOTFOUND");
      }
      return found;
    },
  });
  app = createApp(test.ctx);
}

beforeEach(() => {
  clock = new Date("2026-12-16T12:00:00Z");
  sent = [];
  answer = () => new Response(null, { status: 200 });
  addresses = { "hooks.example.com": ["93.184.216.34"], "homeassistant.local": ["192.168.1.5"], "evil.example.com": ["127.0.0.1"] };
  boot();
});

afterEach(() => {
  test.cleanup();
});

const url = "https://hooks.example.com/in";

async function users() {
  const admin = await createTestUser(test.ctx);
  const alice = await createTestUser(test.ctx);
  return { admin, alice };
}

const callWebhooks = (user: TestUser | undefined, path: string, method?: string, body?: unknown) => call(app, user, `/webhooks${path}`, { method, body });

async function create(user: TestUser, body: Record<string, unknown> = {}): Promise<CreatedWebhook> {
  const response = await callWebhooks(user, "", "POST", { url, events: ["recipe.created", "recipe.updated", "recipe.deleted", "recipe.cooked", "shopping_list.changed"], ...body });
  expect(response.status).toBe(201);
  return jsonOf(response);
}

const detail = async (user: TestUser, id: string): Promise<WebhookDetail> => jsonOf(await callWebhooks(user, `/${id}`));
const payloadsSent = () => sent.map((item) => JSON.parse(item.body) as WebhookPayload);
const recipesSent = () => payloadsSent().flatMap(({ event, data }) => ("recipes" in data ? (data.recipes as WebhookRecipe[]).map((recipe) => ({ event, ...recipe })) : []));

async function advance(seconds: number) {
  clock = new Date(clock.getTime() + seconds * 1000);
  await test.ctx.webhooks.processDue();
}

describe("managing webhooks", () => {
  it("creates a webhook, shows the secret once and lists it without the secret", async () => {
    const { alice } = await users();
    const created = await create(alice);
    expect(created.secret).toMatch(/^whsec_/);
    expect(created.webhook).toMatchObject({ url, active: true, disabledReason: null, consecutiveFailures: 0, lastDelivery: null });
    const text = JSON.stringify([await jsonOf(await callWebhooks(alice, "")), await detail(alice, created.webhook.id)]);
    expect(text).toContain(created.webhook.id);
    expect(text).not.toContain(created.secret);
  });

  it("updates, regenerates the secret, and deletes", async () => {
    const { alice } = await users();
    const created = await create(alice);
    const patched = await jsonOf(await callWebhooks(alice, `/${created.webhook.id}`, "PATCH", { events: ["recipe.created"], active: false }));
    expect(patched.webhook).toMatchObject({ events: ["recipe.created"], active: false });
    const regenerated = (await jsonOf(await callWebhooks(alice, `/${created.webhook.id}/regenerate-secret`, "POST"))) as CreatedWebhook;
    expect(regenerated.secret).not.toBe(created.secret);
    expect((await callWebhooks(alice, `/${created.webhook.id}`, "DELETE")).status).toBe(204);
    expect((await callWebhooks(alice, `/${created.webhook.id}`)).status).toBe(404);
  });

  it("keeps webhooks private to their owner", async () => {
    const { admin, alice } = await users();
    const created = await create(alice);
    expect(((await jsonOf(await callWebhooks(admin, ""))) as { webhooks: Webhook[] }).webhooks).toHaveLength(0);
    for (const [path, method] of [["", "GET"], ["/test", "POST"], ["/regenerate-secret", "POST"], ["", "DELETE"], ["", "PATCH"]] as const) {
      const response = await callWebhooks(admin, `/${created.webhook.id}${path}`, method, method === "PATCH" ? { active: false } : undefined);
      expect(response.status).toBe(404);
    }
  });

  it("needs a signed-in user", async () => {
    expect((await callWebhooks(undefined, "")).status).toBe(401);
    expect((await callWebhooks(undefined, "", "POST", { url, events: ["recipe.created"] })).status).toBe(401);
  });

  it("validates input and limits the number of webhooks", async () => {
    const { alice } = await users();
    expect((await callWebhooks(alice, "", "POST", { url: "ftp://x.example.com", events: ["recipe.created"] })).status).toBe(400);
    expect((await callWebhooks(alice, "", "POST", { url, events: [] })).status).toBe(400);
    expect((await callWebhooks(alice, "", "POST", { url, events: ["user.deleted"] })).status).toBe(400);
    for (let i = 0; i < 10; i++) {
      await create(alice);
    }
    expect((await callWebhooks(alice, "", "POST", { url, events: ["recipe.created"] })).status).toBe(409);
  });

  it("refuses IP literals for private and metadata addresses unless local targets are allowed", async () => {
    const { alice } = await users();
    expect((await callWebhooks(alice, "", "POST", { url: "https://169.254.169.254/x", events: ["recipe.created"] })).status).toBe(400);
    expect((await callWebhooks(alice, "", "POST", { url: "https://192.168.1.5/x", events: ["recipe.created"] })).status).toBe(400);
    expect((await callWebhooks(alice, "", "POST", { url: "https://[::1]/x", events: ["recipe.created"] })).status).toBe(400);
    expect((await callWebhooks(alice, "", "POST", { url: "https://hooks.example.com/x", events: ["recipe.created"] })).status).toBe(201);
    boot({ RISU_WEBHOOKS_ALLOW_PRIVATE_TARGETS: "true" });
    const local = await createTestUser(test.ctx);
    expect((await callWebhooks(local, "", "POST", { url: "http://192.168.1.5/x", events: ["recipe.created"] })).status).toBe(201);
    expect((await callWebhooks(local, "", "POST", { url: "https://169.254.169.254/x", events: ["recipe.created"] })).status).toBe(400);
  });

  it("is a 404 when webhooks are switched off", async () => {
    boot({ RISU_WEBHOOKS_ENABLED: "false" });
    const user = await createTestUser(test.ctx);
    expect((await callWebhooks(user, "")).status).toBe(404);
  });

  it("is closed to API keys, whatever their scopes", async () => {
    const { alice } = await users();
    const { secret } = createApiKey(test.ctx.db, alice.id, { name: "k", scopes: ["recipes:read", "recipes:write", "shopping_list:read", "shopping_list:write"], expiresAt: null });
    for (const [path, method] of [["", "GET"], ["", "POST"], ["/some-id", "DELETE"], ["/some-id/test", "POST"]]) {
      const response = await requestWithKey(app, secret, `/api/v1/webhooks${path}`, { method, body: method === "POST" ? {} : undefined });
      expect(response.status).toBe(403);
    }
  });

  it("is gone with the account", async () => {
    const { alice } = await users();
    const created = await create(alice);
    await callWebhooks(alice, `/${created.webhook.id}/test`, "POST");
    await deleteAccount(test.ctx, alice.id);
    expect(test.ctx.db.select().from(webhooks).all()).toHaveLength(0);
    expect(test.ctx.db.select().from(webhookDeliveries).all()).toHaveLength(0);
    expect(test.ctx.db.select().from(apiKeys).all()).toHaveLength(0);
  });
});

describe("the test button", () => {
  it("sends a signed ping right away and records the result", async () => {
    const { alice } = await users();
    const created = await create(alice);
    const response = await callWebhooks(alice, `/${created.webhook.id}/test`, "POST");
    const { delivery } = (await jsonOf(response)) as { delivery: WebhookDelivery };
    expect(delivery).toMatchObject({ event: "ping", status: "success", httpStatus: 200, attempts: 1, error: null });
    expect(sent).toHaveLength(1);
    expect(payloadsSent()[0]).toMatchObject({ event: "ping", data: { id: created.webhook.id } });
    expect((await detail(alice, created.webhook.id)).webhook.lastDelivery?.id).toBe(delivery.id);
  });

  it("reports a failure once, without retries or counting towards the pause", async () => {
    const { alice } = await users();
    const created = await create(alice);
    answer = () => new Response(null, { status: 500 });
    const { delivery } = (await jsonOf(await callWebhooks(alice, `/${created.webhook.id}/test`, "POST"))) as { delivery: WebhookDelivery };
    expect(delivery).toMatchObject({ status: "failed", httpStatus: 500, error: "http_500" });
    await advance(3600);
    expect(sent).toHaveLength(1);
    expect((await detail(alice, created.webhook.id)).webhook.consecutiveFailures).toBe(0);
  });

  it("does not send to a hostname that now points at a private address", async () => {
    const { alice } = await users();
    const user = await createTestUser(test.ctx);
    const created = await create(user, { url: "https://evil.example.com/x" });
    const { delivery } = (await jsonOf(await callWebhooks(user, `/${created.webhook.id}/test`, "POST"))) as { delivery: WebhookDelivery };
    expect(delivery).toMatchObject({ status: "failed", error: "blocked_target", httpStatus: null });
    expect(sent).toHaveLength(0);
    expect(alice.id).toBeTruthy();
  });

  it("reaches a local target when allowed", async () => {
    boot({ RISU_WEBHOOKS_ALLOW_PRIVATE_TARGETS: "true" });
    const { alice } = await users();
    const created = await create(alice, { url: "http://homeassistant.local:8123/api/webhook/x" });
    const { delivery } = (await jsonOf(await callWebhooks(alice, `/${created.webhook.id}/test`, "POST"))) as { delivery: WebhookDelivery };
    expect(delivery.status).toBe("success");
    expect(sent[0]!.url).toBe("http://homeassistant.local:8123/api/webhook/x");
  });

  it("does not connect when the name points inward by the time the request goes out", async () => {
    let lookups = 0;
    test.cleanup();
    // Real transport: the check sees a public address, the connection a local one (DNS rebinding)
    test = createTestContext({}, { now: () => clock, lookup: async () => (++lookups === 1 ? ["93.184.216.34"] : ["127.0.0.1"]) });
    app = createApp(test.ctx);
    const { alice } = await users();
    const created = await create(alice);
    lookups = 0;
    const { delivery } = (await jsonOf(await callWebhooks(alice, `/${created.webhook.id}/test`, "POST"))) as { delivery: WebhookDelivery };
    expect(delivery).toMatchObject({ status: "failed", error: "blocked_target", httpStatus: null });
    expect(lookups).toBe(2);
  });

  it("allows ten tests a minute per person", async () => {
    boot({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const { admin, alice } = await users();
    const created = await create(alice);
    const other = await create(admin);
    for (let index = 0; index < 10; index++) {
      expect((await callWebhooks(alice, `/${created.webhook.id}/test`, "POST")).status).toBe(200);
    }
    const blocked = await callWebhooks(alice, `/${created.webhook.id}/test`, "POST");
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await callWebhooks(admin, `/${other.webhook.id}/test`, "POST")).status).toBe(200);
    expect(sent).toHaveLength(11);
  });
});

describe("events", () => {
  it("sends the minimal payload with a verifiable signature", async () => {
    const { alice } = await users();
    const created = await create(alice);
    const made = await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();

    expect(sent).toHaveLength(1);
    const item = sent[0]!;
    expect(JSON.parse(item.body)).toEqual({ event: "recipe.created", occurredAt: clock.toISOString(), data: { recipes: [{ id: made.id, title: "Soup", visibility: "private" }] } });
    expect(item.headers[webhookHeaders.event]).toBe("recipe.created");
    expect(item.headers["user-agent"]).toBe("risu-webhooks");
    const timestamp = Number(item.headers[webhookHeaders.timestamp]);
    expect(timestamp).toBe(Math.floor(clock.getTime() / 1000));
    expect(verifySignature(created.secret, timestamp, item.body, item.headers[webhookHeaders.signature]!, timestamp)).toBe(true);
    expect(verifySignature("whsec_other", timestamp, item.body, item.headers[webhookHeaders.signature]!, timestamp)).toBe(false);
    const { deliveries } = await detail(alice, created.webhook.id);
    expect(deliveries[0]).toMatchObject({ event: "recipe.created", status: "success", httpStatus: 200 });
    expect(item.headers[webhookHeaders.delivery]).toBe(deliveries[0]!.id);
  });

  it("sends recipe.created for a copy and recipe.updated when an admin makes a reported recipe private", async () => {
    const { admin, alice } = await users();
    const bob = await createTestUser(test.ctx);
    await create(alice);
    await create(bob);
    const original = await createRecipe(app, bob, { visibility: "public" });
    await test.ctx.webhooks.processDue();
    sent = [];
    const copy = await jsonOf(await request(app, `/api/v1/recipes/${original.id}/copy`, { method: "POST", cookie: alice.cookie }));
    const filed = await jsonOf(await request(app, "/api/v1/reports", { body: { targetType: "recipe", targetId: original.id, reason: "spam" }, cookie: alice.cookie }));
    expect((await request(app, `/api/v1/admin/reports/${filed.id}/make-private`, { method: "POST", body: {}, cookie: admin.cookie })).status).toBe(200);
    await test.ctx.webhooks.processDue();
    expect(recipesSent().map((recipe) => [recipe.event, recipe.id, recipe.visibility]).sort()).toEqual([
      ["recipe.created", copy.id, "private"],
      ["recipe.updated", original.id, "private"],
    ]);
  });

  it("covers updated, deleted and cooked", async () => {
    const { alice } = await users();
    await create(alice);
    const made = await createRecipe(app, alice);
    await request(app, `/api/v1/recipes/${made.id}`, { method: "PUT", body: { title: "Stew", language: "en" }, cookie: alice.cookie });
    await request(app, `/api/v1/recipes/${made.id}/cooked`, { method: "POST", body: {}, cookie: alice.cookie });
    await request(app, `/api/v1/recipes/${made.id}`, { method: "DELETE", cookie: alice.cookie });
    await test.ctx.webhooks.processDue();
    expect(payloadsSent().map((payload) => payload.event).sort()).toEqual(["recipe.cooked", "recipe.created", "recipe.deleted", "recipe.updated"]);
    expect(recipesSent().find((recipe) => recipe.event === "recipe.updated")?.title).toBe("Stew");
  });

  it("sends recipe.updated when the pictures change, and nothing for a rating", async () => {
    const { admin, alice } = await users();
    await create(alice);
    const made = await createPublicRecipe(app, alice, "Soup");
    await test.ctx.webhooks.processDue();
    sent = [];
    const image = await pngOf(64, 64);
    const put = (path: string) => app.request(path, { method: "PUT", body: image, headers: { "origin": testOrigin, "cookie": alice.cookie, "content-type": "image/png" } });
    expect((await put(`/api/v1/recipes/${made.id}/cover`)).status).toBe(200);
    expect((await put(`/api/v1/recipes/${made.id}/steps/s1/picture`)).status).toBe(200);
    expect((await request(app, `/api/v1/recipes/${made.id}/cover`, { method: "DELETE", cookie: alice.cookie })).status).toBe(200);
    expect((await request(app, `/api/v1/recipes/${made.id}/steps/s1/picture`, { method: "DELETE", cookie: alice.cookie })).status).toBe(200);
    expect((await request(app, `/api/v1/recipes/${made.id}/rating`, { method: "PUT", body: { stars: 5 }, cookie: admin.cookie })).status).toBe(200);
    await test.ctx.webhooks.processDue();
    expect(recipesSent().map((recipe) => [recipe.event, recipe.id])).toEqual(Array.from({ length: 4 }, () => ["recipe.updated", made.id]));
  });

  it("tells of many recipes changed at once in one request, and in several when there are very many", async () => {
    const { alice } = await users();
    await create(alice);
    const recipes = Array.from({ length: maxWebhookRecipes + 1 }, (_, index) => ({ id: `r${index}`, title: `Soup ${index}`, visibility: "private" }));
    emitRecipeEvents(test.ctx, "recipe.updated", alice.id, recipes.slice(0, 3));
    await test.ctx.webhooks.processDue();
    expect(payloadsSent()).toMatchObject([{ event: "recipe.updated", data: { recipes: recipes.slice(0, 3) } }]);
    sent = [];
    emitRecipeEvents(test.ctx, "recipe.deleted", alice.id, recipes);
    emitRecipeEvents(test.ctx, "recipe.deleted", alice.id, []);
    await test.ctx.webhooks.processDue();
    expect(sent).toHaveLength(2);
    expect(recipesSent().map((recipe) => recipe.id).sort()).toEqual(recipes.map((recipe) => recipe.id).sort());
  });

  it("only sends the events a webhook chose, and nothing while it is inactive", async () => {
    const { alice } = await users();
    const created = await create(alice, { events: ["recipe.deleted"] });
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    expect(sent).toHaveLength(0);
    await callWebhooks(alice, `/${created.webhook.id}`, "PATCH", { events: ["recipe.created"], active: false });
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    expect(sent).toHaveLength(0);
    await callWebhooks(alice, `/${created.webhook.id}`, "PATCH", { active: true });
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    expect(sent).toHaveLength(1);
  });

  it("fails a queued delivery without sending it when the webhook is switched off before the worker runs", async () => {
    const { alice } = await users();
    const created = await create(alice, { events: ["recipe.created"] });
    await createRecipe(app, alice);
    expect((await detail(alice, created.webhook.id)).deliveries).toMatchObject([{ status: "pending" }]);
    await callWebhooks(alice, `/${created.webhook.id}`, "PATCH", { active: false });
    await test.ctx.webhooks.processDue();
    expect(sent).toHaveLength(0);
    expect((await detail(alice, created.webhook.id)).deliveries).toMatchObject([{ status: "failed", error: "webhook_disabled", attempts: 0 }]);
    await callWebhooks(alice, `/${created.webhook.id}`, "PATCH", { active: true });
    await test.ctx.webhooks.processDue();
    expect(sent).toHaveLength(0);
  });

  it("never sends one user's events to another user's webhook", async () => {
    const { admin, alice } = await users();
    await create(admin);
    await createRecipe(app, alice, { title: "Alice's secret" });
    await test.ctx.webhooks.processDue();
    expect(sent).toHaveLength(0);
  });

  it("sends household shopping list changes to every member, with no item details", async () => {
    const { admin, alice } = await users();
    const bob = await createTestUser(test.ctx);
    const household = await jsonOf(await request(app, "/api/v1/household", { body: { name: "Home" }, cookie: alice.cookie }));
    expect(household.household).toBeTruthy();
    const invite = (await jsonOf(await request(app, "/api/v1/household/invites", { body: {}, cookie: alice.cookie }))).invite as { token: string };
    const accepted = await request(app, "/api/v1/household/invites/accept", { body: { token: invite.token, confirm: true }, cookie: bob.cookie });
    expect(accepted.status).toBeLessThan(300);

    await create(alice, { events: ["shopping_list.changed"] });
    await create(bob, { events: ["shopping_list.changed"], url: "https://hooks.example.com/bob" });
    await create(admin, { events: ["shopping_list.changed"], url: "https://hooks.example.com/admin" });
    await request(app, "/api/v1/shopping-list/items", { body: { name: "Milk" }, cookie: alice.cookie });
    await test.ctx.webhooks.processDue();

    expect(sent.map((item) => item.url).sort()).toEqual(["https://hooks.example.com/bob", url]);
    const payload = payloadsSent()[0]!;
    expect(payload.event).toBe("shopping_list.changed");
    expect(payload.data).toMatchObject({ scope: "household" });
    expect(JSON.stringify(payload)).not.toContain("Milk");
  });

  it("sends meal_plan.changed to the plan's users: one for a personal plan, every member for a household plan", async () => {
    const { admin, alice } = await users();
    const bob = await createTestUser(test.ctx);
    await create(alice, { events: ["meal_plan.changed"] });
    await create(admin, { events: ["meal_plan.changed"], url: "https://hooks.example.com/admin" });
    expect((await request(app, "/api/v1/meal-plan/settings", { method: "PATCH", body: { fillDays: 3 }, cookie: alice.cookie })).status).toBe(200);
    await test.ctx.webhooks.processDue();
    expect(sent.map((item) => item.url)).toEqual([url]);
    expect(payloadsSent()[0]).toMatchObject({ event: "meal_plan.changed", data: { scope: "user" } });

    await request(app, "/api/v1/household", { body: { name: "Home" }, cookie: alice.cookie });
    const invite = (await jsonOf(await request(app, "/api/v1/household/invites", { body: {}, cookie: alice.cookie }))).invite as { token: string };
    await request(app, "/api/v1/household/invites/accept", { body: { token: invite.token, confirm: true }, cookie: bob.cookie });
    await create(bob, { events: ["meal_plan.changed"], url: "https://hooks.example.com/bob" });
    sent.length = 0;
    expect((await request(app, "/api/v1/meal-plan/settings", { method: "PATCH", body: { fillDays: 4 }, cookie: alice.cookie })).status).toBe(200);
    await test.ctx.webhooks.processDue();
    expect(sent.map((item) => item.url).sort()).toEqual(["https://hooks.example.com/bob", url]);
    expect(payloadsSent()[0]).toMatchObject({ event: "meal_plan.changed", data: { scope: "household" } });
  });

  it("pauses the webhooks of banned users until the ban is over", async () => {
    const { alice } = await users();
    const created = await create(alice);
    await createRecipe(app, alice);
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, alice.id)).run();
    await test.ctx.webhooks.processDue();
    expect(sent).toHaveLength(0);
    test.ctx.webhooks.emit({ event: "recipe.created", userIds: [alice.id], data: { recipes: [] } });
    expect(test.ctx.db.select().from(webhookDeliveries).where(eq(webhookDeliveries.webhookId, created.webhook.id)).all()).toHaveLength(1);
    test.ctx.db.update(userTable).set({ banned: false }).where(eq(userTable.id, alice.id)).run();
    await advance(11 * 60);
    expect(sent).toHaveLength(1);
  });
});

describe("retries", () => {
  it("retries with backoff until the delivery works", async () => {
    const { alice } = await users();
    const created = await create(alice);
    answer = () => new Response(null, { status: 503 });
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    expect(sent).toHaveLength(1);
    let { deliveries } = await detail(alice, created.webhook.id);
    expect(deliveries[0]).toMatchObject({ status: "pending", attempts: 1, error: "http_503" });

    await advance(retryDelaysSeconds[0]! - 1);
    expect(sent).toHaveLength(1);
    answer = () => new Response(null, { status: 200 });
    await advance(1);
    expect(sent).toHaveLength(2);
    ({ deliveries } = await detail(alice, created.webhook.id));
    expect(deliveries[0]).toMatchObject({ status: "success", attempts: 2, httpStatus: 200, error: null });
    expect(sent[0]!.headers[webhookHeaders.delivery]).toBe(sent[1]!.headers[webhookHeaders.delivery]);
    expect(sent[0]!.body).toBe(sent[1]!.body);
  });

  it("gives up after the last attempt and uses each delay in turn", async () => {
    const { alice } = await users();
    const created = await create(alice);
    answer = () => new Response(null, { status: 500 });
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    for (const delay of retryDelaysSeconds) {
      await advance(delay);
    }
    expect(sent).toHaveLength(maxAttempts);
    await advance(100_000);
    expect(sent).toHaveLength(maxAttempts);
    const { deliveries, webhook } = await detail(alice, created.webhook.id);
    expect(deliveries[0]).toMatchObject({ status: "failed", attempts: maxAttempts });
    expect(webhook.consecutiveFailures).toBe(1);
  });

  it("treats network errors and timeouts as failures", async () => {
    const { alice } = await users();
    const created = await create(alice);
    answer = () => {
      throw new Error("ECONNREFUSED");
    };
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    expect((await detail(alice, created.webhook.id)).deliveries[0]).toMatchObject({ status: "pending", error: "network_error", httpStatus: null });
    answer = () => {
      throw new DOMException("timed out", "TimeoutError");
    };
    await advance(retryDelaysSeconds[0]!);
    expect((await detail(alice, created.webhook.id)).deliveries[0]).toMatchObject({ error: "timeout" });
  });

  it("does not follow redirects: a 3xx is a failure", async () => {
    const { alice } = await users();
    const created = await create(alice);
    answer = () => new Response(null, { status: 302, headers: { location: "http://127.0.0.1/" } });
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    expect((await detail(alice, created.webhook.id)).deliveries[0]).toMatchObject({ httpStatus: 302, error: "http_302" });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.redirect).toBe("manual");
  });

  it("never sends a delivery twice when worker runs overlap", async () => {
    const { alice } = await users();
    const created = await create(alice);
    let releaseFirst!: () => void;
    let releaseRest!: () => void;
    const first = new Promise<void>((resolve) => (releaseFirst = resolve));
    const rest = new Promise<void>((resolve) => (releaseRest = resolve));
    answer = async () => {
      await (sent.length === 1 ? first : rest);
      return new Response(null, { status: 200 });
    };
    const sentCount = async (count: number) => {
      while (sent.length < count) {
        await Bun.sleep(1);
      }
    };
    await createRecipe(app, alice, { title: "One" });
    const runA = test.ctx.webhooks.processDue();
    await sentCount(1);
    await createRecipe(app, alice, { title: "Two" });
    const runB = test.ctx.webhooks.processDue();
    releaseFirst();
    await sentCount(2);
    const runC = test.ctx.webhooks.processDue();
    releaseRest();
    await Promise.all([runA, runB, runC]);
    expect(recipesSent().map((recipe) => recipe.title)).toEqual(["One", "Two"]);
    expect((await detail(alice, created.webhook.id)).deliveries.map((delivery) => delivery.attempts)).toEqual([1, 1]);
  });

  it("lets a delivery in flight finish when the server stops, and picks up nothing new", async () => {
    const { alice } = await users();
    const created = await create(alice);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    answer = async () => {
      await held;
      return new Response(null, { status: 200 });
    };
    await createRecipe(app, alice, { title: "One" });
    const running = test.ctx.webhooks.processDue();
    while (sent.length < 1) {
      await Bun.sleep(1);
    }
    let stopped = false;
    const stopping = test.ctx.webhooks.stop().then(() => {
      stopped = true;
    });
    await flush();
    expect(stopped).toBe(false);
    release();
    await Promise.all([running, stopping]);
    expect((await detail(alice, created.webhook.id)).deliveries.map((delivery) => delivery.status)).toEqual(["success"]);

    await createRecipe(app, alice, { title: "Two" });
    await advance(60);
    expect(sent).toHaveLength(1);
  });

  it("stops waiting for a delivery that hangs after the timeout and leaves it pending", async () => {
    const { alice } = await users();
    const created = await create(alice);
    answer = () => new Promise<Response>(() => {});
    await createRecipe(app, alice, { title: "One" });
    void test.ctx.webhooks.processDue();
    while (sent.length < 1) {
      await Bun.sleep(1);
    }
    const started = Date.now();
    await test.ctx.webhooks.stop(30);
    expect(Date.now() - started).toBeLessThan(1000);
    expect((await detail(alice, created.webhook.id)).deliveries.map((delivery) => delivery.status)).toEqual(["pending"]);
  });

  it("leaves the test button's ping to the button, even while it is being sent", async () => {
    const { alice } = await users();
    const created = await create(alice);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    answer = async () => {
      await held;
      return new Response(null, { status: 200 });
    };
    const button = callWebhooks(alice, `/${created.webhook.id}/test`, "POST");
    while (sent.length < 1) {
      await Bun.sleep(1);
    }
    const worker = test.ctx.webhooks.processDue();
    release();
    expect((await button).status).toBe(200);
    await worker;
    expect(sent).toHaveLength(1);
  });

  it("answers 404 when the webhook is deleted while its test is being sent", async () => {
    const { alice } = await users();
    const created = await create(alice);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    answer = async () => {
      await held;
      return new Response(null, { status: 200 });
    };
    const button = callWebhooks(alice, `/${created.webhook.id}/test`, "POST");
    while (sent.length < 1) {
      await Bun.sleep(1);
    }
    expect((await callWebhooks(alice, `/${created.webhook.id}`, "DELETE")).status).toBe(204);
    release();
    expect((await button).status).toBe(404);
  });

  it("marks a test as failed that the last stop interrupted", async () => {
    const { alice } = await users();
    const created = await create(alice);
    test.ctx.db.insert(webhookDeliveries).values({ webhookId: created.webhook.id, event: "ping", payload: "{}", nextAttemptAt: clock, createdAt: clock }).run();
    test.ctx.webhooks.start();
    await test.ctx.webhooks.stop();
    expect((await detail(alice, created.webhook.id)).deliveries[0]).toMatchObject({ status: "failed", error: "interrupted" });
    expect(sent).toHaveLength(0);
  });

  it("picks up pending deliveries after a restart", async () => {
    const { alice } = await users();
    const created = await create(alice);
    await createRecipe(app, alice);
    expect(test.ctx.db.select().from(webhookDeliveries).where(eq(webhookDeliveries.status, "pending")).all()).toHaveLength(1);
    const { createWebhookService } = await import("../lib/webhooks/service");
    const restarted = createWebhookService(test.ctx, { fetch: fakeFetch, now: () => clock, lookup: async () => ["93.184.216.34"], autoRun: false });
    await restarted.processDue();
    expect(sent).toHaveLength(1);
    expect((await detail(alice, created.webhook.id)).deliveries[0]?.status).toBe("success");
  });

  it("sends nothing while the database cannot be written, and goes on once it can", async () => {
    const { alice } = await users();
    await create(alice, { events: ["recipe.created"] });
    for (let index = 0; index < 25; index++) {
      await createRecipe(app, alice, { title: `Soup ${index}` });
    }
    test.ctx.db.$client.run("PRAGMA query_only = ON");
    await expect(test.ctx.webhooks.processDue()).rejects.toThrow();
    await flush();
    expect(sent).toHaveLength(0);
    test.ctx.db.$client.run("PRAGMA query_only = OFF");
    await test.ctx.webhooks.processDue();
    expect(sent).toHaveLength(25);
  });

  it("waits for the retry delay when the server stopped before the outcome was recorded", async () => {
    const { alice } = await users();
    const created = await create(alice);
    answer = () => new Promise<Response>(() => {});
    await createRecipe(app, alice);
    void test.ctx.webhooks.processDue();
    while (sent.length < 1) {
      await Bun.sleep(1);
    }
    const { createWebhookService } = await import("../lib/webhooks/service");
    const restarted = createWebhookService(test.ctx, { fetch: fakeFetch, now: () => clock, lookup: async () => ["93.184.216.34"], autoRun: false });
    answer = () => new Response(null, { status: 200 });
    await restarted.processDue();
    expect(sent).toHaveLength(1);
    clock = new Date(clock.getTime() + retryDelaysSeconds[0]! * 1000);
    await restarted.processDue();
    expect(sent).toHaveLength(2);
    expect((await detail(alice, created.webhook.id)).deliveries).toMatchObject([{ status: "success", attempts: 2 }]);
  });

  it("does not let one webhook with many deliveries hold up another", async () => {
    const { admin, alice } = await users();
    await create(alice, { events: ["recipe.created"] });
    await create(admin, { events: ["recipe.created"] });
    for (let index = 0; index < 25; index++) {
      await createRecipe(app, alice, { title: `Alice ${index}` });
    }
    await createRecipe(app, admin, { title: "Admin" });
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    answer = async () => {
      await held;
      return new Response(null, { status: 200 });
    };
    const running = test.ctx.webhooks.processDue();
    await flush();
    expect(recipesSent().map((recipe) => recipe.title)).toContain("Admin");
    expect(sent).toHaveLength(4);
    release();
    await running;
    expect(sent).toHaveLength(26);
  });

  it("switches a webhook off after many failed deliveries in a row and starts afresh when switched on", async () => {
    const { alice } = await users();
    const created = await create(alice);
    answer = () => new Response(null, { status: 500 });
    for (let i = 0; i < disableAfterFailures; i++) {
      await createRecipe(app, alice);
      await test.ctx.webhooks.processDue();
      for (const delay of retryDelaysSeconds) {
        await advance(delay);
      }
    }
    let { webhook } = await detail(alice, created.webhook.id);
    expect(webhook).toMatchObject({ active: false, disabledReason: "failures", consecutiveFailures: disableAfterFailures });
    // Host only: the path may carry a token
    const told = test.ctx.db.select().from(notifications).where(eq(notifications.kind, "webhook_paused")).all();
    expect(told).toMatchObject([{ userId: alice.id, data: { webhookId: created.webhook.id, host: "hooks.example.com" } }]);

    const before = sent.length;
    await createRecipe(app, alice);
    await advance(10_000);
    expect(sent).toHaveLength(before);

    await callWebhooks(alice, `/${created.webhook.id}`, "PATCH", { active: true });
    ({ webhook } = await detail(alice, created.webhook.id));
    expect(webhook).toMatchObject({ active: true, disabledReason: null, consecutiveFailures: 0 });
  });

  it("tells the owner once when several deliveries fail for the last time together", async () => {
    const { alice } = await users();
    const created = await create(alice);
    test.ctx.db.update(webhooks).set({ consecutiveFailures: disableAfterFailures - 1 }).run();
    answer = () => new Response(null, { status: 500 });
    for (let i = 0; i < 3; i++) await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    for (const delay of retryDelaysSeconds) {
      await advance(delay);
    }
    expect((await detail(alice, created.webhook.id)).webhook).toMatchObject({ active: false, disabledReason: "failures" });
    expect(test.ctx.db.select().from(notifications).where(eq(notifications.kind, "webhook_paused")).all()).toHaveLength(1);
  });

  it("sends the paused mail when the owner turned mail on", async () => {
    boot({ RISU_EMAIL_SMTP_HOST: "smtp.example.com", RISU_EMAIL_FROM: "Recipes <recipes@example.com>" });
    const { alice } = await users();
    test.ctx.db.update(userTable).set({ emailVerified: true }).where(eq(userTable.id, alice.id)).run();
    const preferences = await request(app, "/api/v1/notifications/preferences", { method: "PATCH", body: { kinds: { webhook_paused: { email: true } } }, cookie: alice.cookie });
    expect(preferences.status).toBe(200);
    await create(alice);
    test.mail.sent.length = 0;
    answer = () => new Response(null, { status: 500 });
    for (let i = 0; i < disableAfterFailures; i++) {
      await createRecipe(app, alice);
      await test.ctx.webhooks.processDue();
      for (const delay of retryDelaysSeconds) {
        await advance(delay);
      }
    }
    await test.mail.settled();
    expect(test.mail.sent.map((mail) => mail.subject)).toEqual(["Your webhook to hooks.example.com was paused"]);
    expect(test.mail.sent[0]!.text).toContain("https://recipes.example.com/settings/webhooks");
  });

  it("does not notify for a failed test ping", async () => {
    const { alice } = await users();
    const created = await create(alice);
    answer = () => new Response(null, { status: 500 });
    for (let i = 0; i < disableAfterFailures + 1; i++) {
      expect((await callWebhooks(alice, `/${created.webhook.id}/test`, "POST")).status).toBe(200);
    }
    expect(test.ctx.db.select().from(notifications).where(eq(notifications.kind, "webhook_paused")).all()).toEqual([]);
  });

  it("lists many webhooks with their last delivery in as many queries as one", async () => {
    const { alice } = await users();
    const queriesForList = async () => {
      const prepare = spyOn(test.ctx.db.$client, "prepare");
      expect((await callWebhooks(alice, "")).status).toBe(200);
      const total = prepare.mock.calls.length;
      prepare.mockRestore();
      return total;
    };
    await create(alice);
    const one = await queriesForList();
    for (let i = 0; i < 3; i++) {
      await create(alice);
    }
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    expect(await queriesForList()).toBe(one);
    const listed = ((await jsonOf(await callWebhooks(alice, ""))).webhooks ?? []) as Webhook[];
    expect(listed).toHaveLength(4);
    expect(listed.every((item) => item.lastDelivery?.status === "success")).toBe(true);
  });

  it("resets the failure count after a success", async () => {
    const { alice } = await users();
    const created = await create(alice);
    answer = () => new Response(null, { status: 500 });
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    for (const delay of retryDelaysSeconds) {
      await advance(delay);
    }
    expect((await detail(alice, created.webhook.id)).webhook.consecutiveFailures).toBe(1);
    answer = () => new Response(null, { status: 200 });
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    expect((await detail(alice, created.webhook.id)).webhook.consecutiveFailures).toBe(0);
  });

  it("keeps only the latest 20 finished deliveries", async () => {
    const { alice } = await users();
    const created = await create(alice);
    for (let i = 0; i < 25; i++) {
      await createRecipe(app, alice, { title: `Soup ${i}` });
      await advance(1);
    }
    expect(sent).toHaveLength(25);
    const { deliveries } = await detail(alice, created.webhook.id);
    expect(deliveries).toHaveLength(20);
  });
});

describe("the log", () => {
  it("records a delivery with its status, host and timing, never the payload, the secret or the full URL", async () => {
    const { alice } = await users();
    const created = await create(alice, { url: "https://hooks.example.com/in?token=sekrit" });
    await createRecipe(app, alice, { title: "Secret family soup" });
    await test.ctx.webhooks.processDue();
    const entries = test.logs.filter((entry) => entry.area === "webhooks");
    expect(entries).toEqual([expect.objectContaining({ level: "info", message: "Webhook delivered" })]);
    expect(entries[0]!.fields).toMatchObject({ webhookId: created.webhook.id, userId: alice.id, event: "recipe.created", host: "hooks.example.com", status: 200, attempt: 1 });
    const text = JSON.stringify(entries);
    expect(text).not.toContain("Secret family soup");
    expect(text).not.toContain("sekrit");
    expect(text).not.toContain(created.secret);
  });

  it("records a failed attempt that will be retried, and a warning when the retries are used up", async () => {
    const { alice } = await users();
    await create(alice);
    answer = () => new Response("nope", { status: 503 });
    await createRecipe(app, alice);
    await test.ctx.webhooks.processDue();
    expect(test.logs.at(-1)).toMatchObject({ level: "info", message: "Webhook delivery failed, will retry", fields: { status: 503, error: "http_503", retryInSeconds: retryDelaysSeconds[0] } });
    for (const delay of retryDelaysSeconds) {
      await advance(delay);
    }
    const failed = test.logs.filter((entry) => entry.message === "Webhook delivery failed");
    expect(failed).toEqual([expect.objectContaining({ level: "warn", fields: expect.objectContaining({ attempt: maxAttempts, status: 503 }) })]);
  });
});
