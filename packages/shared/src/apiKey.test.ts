import { apiKeyInputSchema, hasScope } from "./apiKey";

describe("apiKeyInputSchema", () => {
  it("trims the name and removes duplicate scopes", () => {
    const parsed = apiKeyInputSchema.parse({ name: "  Home Assistant ", scopes: ["recipes:read", "recipes:read"] });
    expect(parsed.name).toBe("Home Assistant");
    expect(parsed.scopes).toEqual(["recipes:read"]);
  });

  it("needs a name and at least one known scope", () => {
    expect(apiKeyInputSchema.safeParse({ name: " ", scopes: ["recipes:read"] }).success).toBe(false);
    expect(apiKeyInputSchema.safeParse({ name: "a", scopes: [] }).success).toBe(false);
    expect(apiKeyInputSchema.safeParse({ name: "a", scopes: ["billing:write"] }).success).toBe(false);
  });

  it("accepts a future expiry and rejects a past one", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(apiKeyInputSchema.safeParse({ name: "a", scopes: ["recipes:read"], expiresAt: future }).success).toBe(true);
    expect(apiKeyInputSchema.safeParse({ name: "a", scopes: ["recipes:read"], expiresAt: null }).success).toBe(true);
    expect(apiKeyInputSchema.safeParse({ name: "a", scopes: ["recipes:read"], expiresAt: past }).success).toBe(false);
  });

  it("needs an expiry on keys with admin scopes", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(apiKeyInputSchema.safeParse({ name: "a", scopes: ["recipes:read", "admin:read"] }).success).toBe(false);
    expect(apiKeyInputSchema.safeParse({ name: "a", scopes: ["admin:write"], expiresAt: null }).success).toBe(false);
    expect(apiKeyInputSchema.safeParse({ name: "a", scopes: ["admin:write"], expiresAt: future }).success).toBe(true);
  });
});

describe("hasScope", () => {
  it("checks the exact scope", () => {
    expect(hasScope(["recipes:read"], "recipes:read")).toBe(true);
    expect(hasScope(["recipes:read"], "recipes:write")).toBe(false);
  });
});
