import type { CreatedApiKey } from "@risu/shared/apiKey";
import type { TestUser } from "../test/authHelpers";
import type { FakeAi } from "../test/fakeAi";
import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { createApp } from "../app";
import { instanceSettings } from "../db/schema";
import { call } from "../test/apiHelpers";
import { createTestUser, jsonOf, requestWithKey, testOrigin } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { aiSettings, createFakeAi } from "../test/fakeAi";

let ai: FakeAi;
let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;
let admin: TestUser;

beforeEach(async () => {
  ai = createFakeAi();
  test = createTestContext({}, {}, {}, {}, ai.deps);
  app = createApp(test.ctx);
  admin = await createTestUser(test.ctx, { role: "admin" });
});
afterEach(() => test.cleanup());

const save = (body: object) => call(app, admin, "/admin/ai", { method: "PUT", body });
const errorOf = async (response: Response) => [response.status, (await jsonOf(response)).error];
const custom = { provider: "custom", address: "http://ollama.lan:11434/v1/", model: "llama", enabled: true };
const chat = (content: string) => () => Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });

describe("/api/v1/admin/ai", () => {
  it("is only for admins, and closed for API keys", async () => {
    const user = await createTestUser(test.ctx);
    for (const [method, path, body] of [["GET", "/admin/ai"], ["PUT", "/admin/ai", aiSettings()], ["POST", "/admin/ai/models", { provider: "openai", apiKey: "k" }], ["DELETE", "/admin/ai"]] as const) {
      expect((await call(app, undefined, path, { method, body })).status).toBe(401);
      expect((await call(app, user, path, { method, body })).status).toBe(403);
    }
    const { secret } = (await jsonOf(await call(app, admin, "/api-keys", { body: { name: "k", scopes: ["admin:read", "admin:write"], expiresAt: new Date(Date.now() + 60_000).toISOString() } }))) as CreatedApiKey;
    expect((await requestWithKey(app, secret, "/api/v1/admin/ai")).status).toBe(403);
    expect(ai.calls).toEqual([]);
  });

  it("tests the connection, then keeps the key sealed and never shows or logs it", async () => {
    const response = await save(aiSettings({ apiKey: " sk-very-secret " }));
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      setup: { provider: "openai", hasKey: true, address: null, model: "gpt-6", readsImages: true, enabled: true },
      access: "everyone",
      people: [],
      monthlyLimit: 100,
      usage: [],
    });
    expect(ai.calls.map(({ headers }) => headers.authorization)).toEqual(["Bearer sk-very-secret"]);
    const stored = JSON.stringify(test.ctx.db.select().from(instanceSettings).all());
    for (const place of [text, stored, JSON.stringify(test.logs)]) {
      expect(place).not.toContain("sk-very-secret");
    }
  });

  it("starts empty and forgets everything with the key", async () => {
    const empty = { setup: null, access: "everyone", people: [], monthlyLimit: 100, usage: [] };
    expect(await jsonOf(await call(app, admin, "/admin/ai"))).toEqual(empty);
    await save(aiSettings({ access: "selected", userIds: [admin.id], monthlyLimit: 7 }));
    expect(await jsonOf(await call(app, admin, "/admin/ai"))).toMatchObject({ access: "selected", people: [{ id: admin.id }], monthlyLimit: 7 });
    expect((await call(app, admin, "/admin/ai", { method: "DELETE" })).status).toBe(204);
    expect(await jsonOf(await call(app, admin, "/admin/ai"))).toEqual(empty);
    expect((await save({ ...aiSettings(), apiKey: undefined })).status).toBe(400);
  });

  it("asks again only when the connection or the model changed", async () => {
    await save(aiSettings());
    expect((await save({ ...aiSettings({ enabled: false, monthlyLimit: 3 }), apiKey: undefined })).status).toBe(200);
    expect(ai.calls).toHaveLength(1);
    await save({ ...aiSettings({ model: "gpt-7" }), apiKey: undefined });
    expect(ai.calls).toHaveLength(2);
    expect(ai.calls[1]!.headers.authorization).toBe("Bearer sk-test-1");
  });

  it("never sends a stored key to another provider or address", async () => {
    await save(aiSettings());
    const response = await save({ provider: "anthropic", model: "claude", enabled: true });
    expect(response.status).toBe(400);
    expect((await jsonOf(response)).issues[0].path).toEqual(["apiKey"]);
    ai.willRespond(chat("{\"color\":\"blue\"}"));
    await save({ ...custom, apiKey: "own-key" });
    ai.willRespond(() => Response.json({ data: [] }));
    await call(app, admin, "/admin/ai/models", { body: { provider: "custom", address: "http://evil.lan/v1" } });
    expect(ai.calls.at(-1)).toMatchObject({ url: "http://evil.lan/v1/models" });
    expect(ai.calls.at(-1)!.headers).not.toHaveProperty("authorization");
  });

  it.each([
    [401, {}, "ai_key_refused"],
    [429, { error: { type: "insufficient_quota" } }, "ai_out_of_credit"],
    [302, {}, "ai_unreachable"],
  ])("saves nothing when the provider answers %d", async (status, body, code) => {
    ai.willRespond(() => Response.json(body, { status }));
    expect(await errorOf(await save(aiSettings()))).toEqual([422, code]);
    expect((await jsonOf(await call(app, admin, "/admin/ai"))).setup).toBeNull();
  });

  it("notices a model without eyes, whether it says so or refuses pictures", async () => {
    ai.willAnswer({ color: "none" });
    expect((await jsonOf(await save(aiSettings()))).setup.readsImages).toBe(false);
    ai.willRespond(() => Response.json({ error: { message: "No pictures" } }, { status: 400 }));
    ai.willAnswer({ color: "none" });
    expect((await jsonOf(await save(aiSettings({ model: "gpt-3" })))).setup.readsImages).toBe(false);
    ai.willRespond(() => Response.json({}, { status: 404 }));
    ai.willRespond(() => Response.json({}, { status: 404 }));
    expect(await errorOf(await save(aiSettings({ model: "gpt-none" })))).toEqual([422, "ai_model_refused"]);
  });

  it("does not take a busy provider for a model without eyes", async () => {
    ai.willRespond(() => Response.json({}, { status: 429 }));
    expect(await errorOf(await save(aiSettings()))).toEqual([422, "ai_rate_limited"]);
    ai.willRespond(() => Response.json({}, { status: 500 }));
    ai.willRespond(chat("{\"color\":\"none\"}"));
    expect((await jsonOf(await save(custom))).setup.readsImages).toBe(false);
  });

  it("tries again when the provider is overloaded, but gives up after the third time", async () => {
    // Google wraps some errors in a list
    const overloaded = () => Response.json([{ error: { message: "High demand" } }], { status: 503 });
    ai.willRespond(overloaded);
    expect((await save(aiSettings())).status).toBe(200);
    expect(ai.calls).toHaveLength(2);
    Array.from({ length: 3 }, () => ai.willRespond(overloaded));
    expect(await errorOf(await save(aiSettings({ model: "gpt-7" })))).toEqual([422, "ai_busy"]);
    expect(ai.calls).toHaveLength(5);
    const { fields } = test.logs.findLast(({ message }) => message === "The AI provider refused a request")!;
    expect(fields).toMatchObject({ model: "gpt-7", files: 1, tries: 3, status: 503, message: "High demand" });
  });

  it("asks an overloaded Gemini without the format the next time, as that is easier to answer", async () => {
    ai.willRespond(() => Response.json({ error: { code: "service_unavailable", message: "High demand" } }, { status: 503 }));
    ai.willRespond(() => Response.json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: "```json\n{\"color\":\"blue\"}\n```" }] }] }));
    expect((await jsonOf(await save(aiSettings({ provider: "gemini", model: "gemini-4" })))).setup).toMatchObject({ provider: "gemini", readsImages: true });
    expect(ai.calls.map(({ body }) => "response_format" in body)).toEqual([true, false]);
  });

  it("does not try again after a limit or another fault", async () => {
    for (const [status, code] of [[429, "ai_rate_limited"], [500, "ai_provider_error"]] as const) {
      ai.calls.length = 0;
      ai.willRespond(() => Response.json({}, { status }));
      expect(await errorOf(await save(aiSettings()))).toEqual([422, code]);
      expect(ai.calls).toHaveLength(1);
    }
  });

  it("keeps the key out of the log when the server repeats it", async () => {
    const refuse = () => Response.json({ error: { message: "Bad request with own-key-1" } }, { status: 400 });
    Array.from({ length: 4 }, () => ai.willRespond(refuse));
    expect(await errorOf(await save({ ...custom, apiKey: "own-key-1" }))).toEqual([422, "ai_model_refused"]);
    expect(JSON.stringify(test.logs)).toContain("Bad request with ***");
    expect(JSON.stringify(test.logs)).not.toContain("own-key-1");
  });

  it("keeps the connection open while the model is tested", async () => {
    const answersLate = mock(() => {});
    const init = { method: "PUT", body: JSON.stringify(aiSettings()), headers: { "content-type": "application/json", "cookie": admin.cookie, "origin": testOrigin } };
    expect((await app.request("/api/v1/admin/ai", init, { answersLate })).status).toBe(200);
    expect(answersLate).toHaveBeenCalledTimes(1);
  });

  it("works with a server at home that has no key and refuses schemas", async () => {
    ai.willRespond(() => Response.json({ error: "response_format is not supported" }, { status: 400 }));
    ai.willRespond(chat("```json\n{\"color\":\"blue\"}\n```"));
    expect((await jsonOf(await save(custom))).setup).toEqual({ provider: "custom", hasKey: false, address: "http://ollama.lan:11434/v1", model: "llama", readsImages: true, enabled: true });
    expect(ai.calls.map(({ url, body }) => [url, "response_format" in body])).toEqual([["http://ollama.lan:11434/v1/chat/completions", true], ["http://ollama.lan:11434/v1/chat/completions", false]]);
  });

  it.each([
    ["http://169.254.169.254/v1", 400, "blocked_target"],
    ["http://ai.example.com/v1", 400, "invalid_url"],
    ["file:///etc/passwd", 400, "invalid_url"],
    [undefined, 400, "validation_failed"],
  ])("refuses the address %s", async (address, status, code) => {
    expect(await errorOf(await save({ ...custom, address }))).toEqual([status, code]);
    expect(ai.calls).toEqual([]);
  });

  it("lists the models for a key that is not saved yet", async () => {
    ai.willRespond(() => Response.json({ data: [{ id: "gpt-6" }] }));
    expect(await jsonOf(await call(app, admin, "/admin/ai/models", { body: { provider: "openai", apiKey: "sk-new" } }))).toEqual({ models: [{ id: "gpt-6", name: "gpt-6" }] });
    ai.willRespond(() => new Response("<html>", { status: 200 }));
    expect(await errorOf(await call(app, admin, "/admin/ai/models", { body: { provider: "openai", apiKey: "sk-new" } }))).toEqual([422, "ai_failed"]);
    expect((await jsonOf(await call(app, admin, "/admin/ai"))).setup).toBeNull();
  });
});
