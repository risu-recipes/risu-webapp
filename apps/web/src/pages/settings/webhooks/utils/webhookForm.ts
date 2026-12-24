import type { Webhook, WebhookDelivery, WebhookDeliveryEvent, WebhookEvent, WebhookInput, WebhookPatch } from "@risu/shared/webhook";
import { webhookUrlMaxLength } from "@risu/shared/webhook";

/** Keys of `integrations:webhooks.event` (a dot cannot be part of a key) */
export const webhookEventKeys: Record<WebhookDeliveryEvent, "recipeCreated" | "recipeUpdated" | "recipeDeleted" | "recipeCooked" | "shoppingListChanged" | "mealPlanChanged" | "ping"> = {
  "recipe.created": "recipeCreated",
  "recipe.updated": "recipeUpdated",
  "recipe.deleted": "recipeDeleted",
  "recipe.cooked": "recipeCooked",
  "shopping_list.changed": "shoppingListChanged",
  "meal_plan.changed": "mealPlanChanged",
  "ping": "ping",
};

export interface WebhookDraft {
  url: string;
  events: WebhookEvent[];
  active: boolean;
}

export const emptyWebhookDraft: WebhookDraft = { url: "", events: [], active: true };

export const draftOf = ({ url, events, active }: Webhook): WebhookDraft => ({ url, events, active });

export type WebhookFormError = "urlRequired" | "urlInvalid" | "eventsRequired";

export function validateWebhookDraft({ url, events }: WebhookDraft): WebhookFormError | null {
  const trimmed = url.trim();
  if (!trimmed) return "urlRequired";
  let parsed: URL | null = null;
  try {
    parsed = new URL(trimmed);
  } catch {
    parsed = null;
  }
  if (!parsed || !/^https?:$/.test(parsed.protocol) || trimmed.length > webhookUrlMaxLength) return "urlInvalid";
  if (events.length === 0) return "eventsRequired";
  return null;
}

export const webhookInput = ({ url, events, active }: WebhookDraft): WebhookInput => ({ url: url.trim(), events, active });

/** Only what differs from the saved webhook; null when nothing does */
export function webhookPatch(saved: Webhook, draft: WebhookDraft): WebhookPatch | null {
  const patch: WebhookPatch = {};
  if (draft.url.trim() !== saved.url) patch.url = draft.url.trim();
  if (draft.events.length !== saved.events.length || draft.events.some((event) => !saved.events.includes(event))) patch.events = draft.events;
  if (draft.active !== saved.active) patch.active = draft.active;
  return Object.keys(patch).length > 0 ? patch : null;
}

export type DeliveryTone = "success" | "danger" | "default";

export const deliveryTone = (delivery: Pick<WebhookDelivery, "status">): DeliveryTone =>
  delivery.status === "success" ? "success" : delivery.status === "failed" ? "danger" : "default";
