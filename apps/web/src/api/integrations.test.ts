import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApiKey, listApiKeys, revokeApiKey } from "./apiKeys";
import { createWebhook, deleteWebhook, getWebhook, listWebhooks, regenerateWebhookSecret, sendTestWebhook, updateWebhook } from "./webhooks";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("api keys api", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists, creates and revokes", async () => {
    mocks.request.mockResolvedValueOnce({ keys: [{ id: "k1" }] });
    expect(await listApiKeys()).toEqual([{ id: "k1" }]);
    expect(mocks.request).toHaveBeenLastCalledWith("/api-keys");
    const input = { name: "Home", scopes: ["recipes:read" as const], expiresAt: null };
    await createApiKey(input);
    expect(mocks.request).toHaveBeenLastCalledWith("/api-keys", { method: "POST", body: input });
    await revokeApiKey("k1");
    expect(mocks.request).toHaveBeenLastCalledWith("/api-keys/k1", { method: "DELETE" });
  });
});

describe("webhooks api", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists and reads", async () => {
    mocks.request.mockResolvedValueOnce({ webhooks: [{ id: "w1" }] });
    expect(await listWebhooks()).toEqual([{ id: "w1" }]);
    expect(mocks.request).toHaveBeenLastCalledWith("/webhooks");
    await getWebhook("w1");
    expect(mocks.request).toHaveBeenLastCalledWith("/webhooks/w1");
  });

  it("creates, updates and deletes", async () => {
    const input = { url: "https://x.test/h", events: ["recipe.created" as const] };
    await createWebhook(input);
    expect(mocks.request).toHaveBeenLastCalledWith("/webhooks", { method: "POST", body: input });
    mocks.request.mockResolvedValueOnce({ webhook: { id: "w1" } });
    expect(await updateWebhook("w1", { active: false })).toEqual({ id: "w1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/webhooks/w1", { method: "PATCH", body: { active: false } });
    await deleteWebhook("w1");
    expect(mocks.request).toHaveBeenLastCalledWith("/webhooks/w1", { method: "DELETE" });
  });

  it("regenerates the secret and sends a test", async () => {
    await regenerateWebhookSecret("w1");
    expect(mocks.request).toHaveBeenLastCalledWith("/webhooks/w1/regenerate-secret", { method: "POST" });
    mocks.request.mockResolvedValueOnce({ delivery: { id: "d1" } });
    expect(await sendTestWebhook("w1")).toEqual({ id: "d1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/webhooks/w1/test", { method: "POST" });
  });
});
