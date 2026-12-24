import type { Webhook, WebhookDelivery } from "@risu/shared/webhook";

export function makeDelivery(patch: Partial<WebhookDelivery> = {}): WebhookDelivery {
  return {
    id: "d1",
    event: "shopping_list.changed",
    status: "success",
    attempts: 1,
    httpStatus: 200,
    durationMs: 40,
    error: null,
    createdAt: new Date().toISOString(),
    finishedAt: new Date().toISOString(),
    ...patch,
  };
}

/** An active webhook whose last delivery arrived */
export function makeWebhook(patch: Partial<Webhook> = {}): Webhook {
  return {
    id: "w1",
    url: "http://homeassistant.local:8123/api/webhook/x",
    events: ["shopping_list.changed"],
    active: true,
    disabledReason: null,
    consecutiveFailures: 0,
    lastDelivery: makeDelivery(),
    createdAt: "2026-12-01T10:00:00.000Z",
    ...patch,
  };
}
