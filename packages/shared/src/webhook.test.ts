import { webhookInputSchema, webhookPatchSchema } from "./webhook";

describe("webhookInputSchema", () => {
  it("accepts http and https URLs and removes duplicate events", () => {
    const parsed = webhookInputSchema.parse({ url: "https://example.com/hook", events: ["recipe.created", "recipe.created"] });
    expect(parsed.events).toEqual(["recipe.created"]);
    expect(webhookInputSchema.safeParse({ url: "http://homeassistant.local:8123/x", events: ["recipe.created"] }).success).toBe(true);
  });

  it("rejects other schemes, unknown events and no events", () => {
    expect(webhookInputSchema.safeParse({ url: "ftp://example.com", events: ["recipe.created"] }).success).toBe(false);
    expect(webhookInputSchema.safeParse({ url: "https://example.com", events: ["user.deleted"] }).success).toBe(false);
    expect(webhookInputSchema.safeParse({ url: "https://example.com", events: [] }).success).toBe(false);
  });
});

describe("webhookPatchSchema", () => {
  it("needs at least one field", () => {
    expect(webhookPatchSchema.safeParse({}).success).toBe(false);
    expect(webhookPatchSchema.safeParse({ active: false }).success).toBe(true);
  });
});
