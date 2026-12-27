import { z } from "zod";
import { atLeastOneField } from "./schemaParts";

/** `ping` is only sent by the test button */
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

export const webhookInputSchema = webhookFieldsSchema.partial({ active: true });

/** `active: true` also clears an automatic pause */
export const webhookPatchSchema = webhookFieldsSchema.partial().refine(...atLeastOneField);

export type WebhookInput = z.output<typeof webhookInputSchema>;
export type WebhookPatch = z.output<typeof webhookPatchSchema>;

export type WebhookDeliveryStatus = "pending" | "success" | "failed";

export interface WebhookDelivery {
  id: string;
  event: WebhookDeliveryEvent;
  status: WebhookDeliveryStatus;
  /** Send attempts */
  attempts: number;
  /** Null without an answer */
  httpStatus: number | null;
  durationMs: number | null;
  /** E.g. `timeout`, `blocked_target`, `http_500` */
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface Webhook {
  id: string;
  url: string;
  events: WebhookEvent[];
  active: boolean;
  /** Auto-off after repeated failures */
  disabledReason: "failures" | null;
  consecutiveFailures: number;
  lastDelivery: WebhookDelivery | null;
  createdAt: string;
}

/** The only time the secret is visible */
export interface CreatedWebhook {
  webhook: Webhook;
  secret: string;
}

export interface WebhookDetail {
  webhook: Webhook;
  deliveries: WebhookDelivery[];
}

/** Enough to fetch the rest */
export interface WebhookRecipe {
  id: string;
  title: string;
  visibility: string;
}

/** More come as several requests */
export const maxWebhookRecipes = 500;

export interface WebhookPayload {
  event: WebhookDeliveryEvent;
  occurredAt: string;
  /** `recipe.created/updated/deleted` use `recipes`, even for one; others `id` */
  data: { id: string; [key: string]: unknown } | { recipes: WebhookRecipe[] };
}

export const webhookHeaders = {
  event: "x-webhook-event",
  delivery: "x-webhook-id",
  timestamp: "x-webhook-timestamp",
  signature: "x-webhook-signature",
} as const;

/** Replay protection: refuse older timestamps */
export const webhookToleranceSeconds = 300;
