import type { Webhook } from "@risu/shared/webhook";
import { describe, expect, it } from "vitest";
import { deliveryTone, draftOf, validateWebhookDraft, webhookInput, webhookPatch } from "./webhookForm";

const saved: Webhook = {
  id: "w1",
  url: "http://localhost:8123/hook",
  events: ["recipe.created", "meal_plan.changed"],
  active: true,
  disabledReason: null,
  consecutiveFailures: 0,
  lastDelivery: null,
  createdAt: "2026-12-16T10:00:00.000Z",
};

describe("validateWebhookDraft", () => {
  const draft = { url: "https://example.com/hook", events: ["recipe.created" as const], active: true };

  it("accepts an http or https address with an event", () => {
    expect(validateWebhookDraft(draft)).toBeNull();
    expect(validateWebhookDraft({ ...draft, url: "http://homeassistant.local:8123/api/webhook/x" })).toBeNull();
  });

  it("asks for an address that works", () => {
    expect(validateWebhookDraft({ ...draft, url: "  " })).toBe("urlRequired");
    expect(validateWebhookDraft({ ...draft, url: "not a url" })).toBe("urlInvalid");
    expect(validateWebhookDraft({ ...draft, url: "ftp://example.com" })).toBe("urlInvalid");
  });

  it("asks for at least one event", () => {
    expect(validateWebhookDraft({ ...draft, events: [] })).toBe("eventsRequired");
  });
});

describe("webhookInput", () => {
  it("trims the address", () => {
    expect(webhookInput({ url: " https://x.test/h ", events: ["recipe.created"], active: true }).url).toBe("https://x.test/h");
  });
});

describe("webhookPatch", () => {
  it("is null when nothing changed, whatever order the events are in", () => {
    expect(webhookPatch(saved, draftOf(saved))).toBeNull();
    expect(webhookPatch(saved, { ...draftOf(saved), events: ["meal_plan.changed", "recipe.created"] })).toBeNull();
  });

  it("holds only the changed fields", () => {
    expect(webhookPatch(saved, { ...draftOf(saved), url: "https://x.test/h" })).toEqual({ url: "https://x.test/h" });
    expect(webhookPatch(saved, { ...draftOf(saved), active: false })).toEqual({ active: false });
    expect(webhookPatch(saved, { ...draftOf(saved), events: ["recipe.cooked"] })).toEqual({ events: ["recipe.cooked"] });
  });
});

describe("deliveryTone", () => {
  it("colours by status", () => {
    expect(deliveryTone({ status: "success" })).toBe("success");
    expect(deliveryTone({ status: "failed" })).toBe("danger");
    expect(deliveryTone({ status: "pending" })).toBe("default");
  });
});
