import { z } from "zod";
import { atLeastOneField } from "./schemaParts";

/** What a webhook can subscribe to; `ping` is only ever sent by the test button */
export const webhookEvents = ["recipe.created", "recipe.updated", "recipe.deleted", "recipe.cooked", "shopping_list.changed", "meal_plan.changed"] as const;
export type WebhookEvent = (typeof webhookEvents)[number];
export type WebhookDeliveryEvent = WebhookEvent | "ping";

export const webhookEventSchema = z.enum(webhookEvents);

export const webhookUrlMaxLength = 2000;
export const maxWebhooksPerUser = 10;

const webhookFieldsSchema = z.object({
  url: z.url({ protocol: /^https?$/ }).max(webhookUrlMaxLength),
  events: z
    .array(webhookEventSchema)
    .min(1)
    .transform((events) => [...new Set(events)]),
  active: z.boolean(),
});

/** Body of `POST /api/v1/webhooks` */
export const webhookInputSchema = webhookFieldsSchema.partial({ active: true });

/** Body of `PATCH /api/v1/webhooks/:id`; turning `active` on again also clears an automatic pause */
export const webhookPatchSchema = webhookFieldsSchema.partial().refine(...atLeastOneField);

export type WebhookInput = z.output<typeof webhookInputSchema>;
export type WebhookPatch = z.output<typeof webhookPatchSchema>;

export type WebhookDeliveryStatus = "pending" | "success" | "failed";

export interface WebhookDelivery {
  id: string;
  event: WebhookDeliveryEvent;
  status: WebhookDeliveryStatus;
  /** How many times we tried to send it */
  attempts: number;
  /** Status code of the last answer; null when there was none */
  httpStatus: number | null;
  durationMs: number | null;
  /** Why the last attempt failed, e.g. `timeout`, `blocked_target`, `http_500` */
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface Webhook {
  id: string;
  url: string;
  events: WebhookEvent[];
  active: boolean;
  /** `failures` when it was switched off after too many failed deliveries in a row */
  disabledReason: "failures" | null;
  consecutiveFailures: number;
  lastDelivery: WebhookDelivery | null;
  createdAt: string;
}

/** Answer of `POST /api/v1/webhooks` and of `.../regenerate-secret`: the only time the secret is visible */
export interface CreatedWebhook {
  webhook: Webhook;
  secret: string;
}

export interface WebhookDetail {
  webhook: Webhook;
  deliveries: WebhookDelivery[];
}

/** One of `data.recipes`: what a receiver needs to fetch the rest */
export interface WebhookRecipe {
  id: string;
  title: string;
  visibility: string;
}

/** A change to more recipes than this comes as several requests */
export const maxWebhookRecipes = 500;

/** What a receiver gets as the request body */
export interface WebhookPayload {
  event: WebhookDeliveryEvent;
  occurredAt: string;
  /** `recipe.created`, `recipe.updated` and `recipe.deleted` have `recipes`, also for a single one; every other event an `id` */
  data: { id: string; [key: string]: unknown } | { recipes: WebhookRecipe[] };
}

export const webhookHeaders = {
  event: "x-webhook-event",
  delivery: "x-webhook-id",
  timestamp: "x-webhook-timestamp",
  signature: "x-webhook-signature",
} as const;

/** Receivers should refuse requests whose timestamp is older than this (replay protection) */
export const webhookToleranceSeconds = 300;
