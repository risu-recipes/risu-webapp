import type { CreatedWebhook, Webhook, WebhookDelivery, WebhookDetail, WebhookInput, WebhookPatch } from "@risu/shared/webhook";
import type { DbConfigCtx, ServiceCtx } from "../../context";
import type { WebhookDeliveryRow, WebhookRow } from "../../db/schema";
import { randomBytes } from "node:crypto";
import { maxWebhooksPerUser } from "@risu/shared/webhook";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { webhookDeliveries, webhooks } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { checkTargetOffline, TargetError } from "../http/outbound/targets";

export const deliveriesKept = 20;

export function toDelivery(row: WebhookDeliveryRow): WebhookDelivery {
  return {
    id: row.id,
    event: row.event,
    status: row.status,
    attempts: row.attempts,
    httpStatus: row.httpStatus,
    durationMs: row.durationMs,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}

function latestDeliveries(db: DbConfigCtx["db"], webhookId: string, limit: number): WebhookDeliveryRow[] {
  return db.select().from(webhookDeliveries).where(eq(webhookDeliveries.webhookId, webhookId)).orderBy(desc(webhookDeliveries.createdAt), desc(webhookDeliveries.id)).limit(limit).all();
}

/** The newest delivery of each of the webhooks, in one query */
function lastDeliveries(db: DbConfigCtx["db"], webhookIds: string[]): Map<string, WebhookDeliveryRow> {
  if (webhookIds.length === 0) {
    return new Map();
  }
  const newest = db
    .select({ id: webhookDeliveries.id, rank: sql<number>`row_number() over (partition by ${webhookDeliveries.webhookId} order by ${webhookDeliveries.createdAt} desc, ${webhookDeliveries.id} desc)`.as("rank") })
    .from(webhookDeliveries)
    .where(inArray(webhookDeliveries.webhookId, webhookIds))
    .as("newest");
  const rows = db
    .select({ delivery: webhookDeliveries })
    .from(webhookDeliveries)
    .innerJoin(newest, and(eq(newest.id, webhookDeliveries.id), eq(newest.rank, 1)))
    .all();
  return new Map(rows.map((row) => [row.delivery.webhookId, row.delivery]));
}

function toWebhook(row: WebhookRow, last: WebhookDeliveryRow | undefined): Webhook {
  return {
    id: row.id,
    url: row.url,
    events: row.events,
    active: row.active,
    disabledReason: row.disabledReason,
    consecutiveFailures: row.consecutiveFailures,
    lastDelivery: last ? toDelivery(last) : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export const newSecret = () => `whsec_${randomBytes(32).toString("base64url")}`;

/** Turns a refused target into a 400 the form can show */
function assertTargetAllowed(ctx: DbConfigCtx, url: string): void {
  try {
    checkTargetOffline(url, { allowPrivate: ctx.config.webhooks.allow_private_targets });
  } catch (error) {
    if (error instanceof TargetError) {
      throw new CodedHttpException(400, "validation_failed", error.message);
    }
    throw error;
  }
}

export function assertEnabled(ctx: ServiceCtx): void {
  if (!ctx.config.webhooks.enabled) {
    throw new CodedHttpException(404, "not_found", "Webhooks are turned off on this server");
  }
}

export function findWebhook(ctx: DbConfigCtx, userId: string, id: string): WebhookRow {
  const row = ctx.db.select().from(webhooks).where(and(eq(webhooks.id, id), eq(webhooks.userId, userId))).get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Webhook not found");
  }
  return row;
}

export function listWebhooks(ctx: DbConfigCtx, userId: string): Webhook[] {
  const rows = ctx.db.select().from(webhooks).where(eq(webhooks.userId, userId)).orderBy(asc(webhooks.createdAt)).all();
  const last = lastDeliveries(ctx.db, rows.map((row) => row.id));
  return rows.map((row) => toWebhook(row, last.get(row.id)));
}

export function getWebhook(ctx: DbConfigCtx, userId: string, id: string): WebhookDetail {
  const row = findWebhook(ctx, userId, id);
  const deliveries = latestDeliveries(ctx.db, id, deliveriesKept);
  return { webhook: toWebhook(row, deliveries[0]), deliveries: deliveries.map(toDelivery) };
}

/** The secret is returned here and by `regenerateSecret` only */
export function createWebhook(ctx: DbConfigCtx, userId: string, input: WebhookInput): CreatedWebhook {
  assertTargetAllowed(ctx, input.url);
  if (ctx.db.select({ id: webhooks.id }).from(webhooks).where(eq(webhooks.userId, userId)).all().length >= maxWebhooksPerUser) {
    throw new CodedHttpException(409, "conflict", `You can have at most ${maxWebhooksPerUser} webhooks`);
  }
  const secret = newSecret();
  const row = ctx.db.insert(webhooks).values({ userId, url: input.url, events: input.events, secret, active: input.active ?? true }).returning().get();
  return { webhook: toWebhook(row, latestDeliveries(ctx.db, row.id, 1)[0]), secret };
}

export function updateWebhook(ctx: DbConfigCtx, userId: string, id: string, patch: WebhookPatch): Webhook {
  findWebhook(ctx, userId, id);
  if (patch.url !== undefined) {
    assertTargetAllowed(ctx, patch.url);
  }
  const row = ctx.db
    .update(webhooks)
    .set({
      ...(patch.url !== undefined ? { url: patch.url } : {}),
      ...(patch.events !== undefined ? { events: patch.events } : {}),
      // Switching it on again starts afresh after an automatic pause
      ...(patch.active === true ? { active: true, disabledReason: null, consecutiveFailures: 0 } : {}),
      ...(patch.active === false ? { active: false } : {}),
    })
    .where(eq(webhooks.id, id))
    .returning()
    .get();
  return toWebhook(row, latestDeliveries(ctx.db, row.id, 1)[0]);
}

export function regenerateSecret(ctx: DbConfigCtx, userId: string, id: string): CreatedWebhook {
  findWebhook(ctx, userId, id);
  const secret = newSecret();
  const row = ctx.db.update(webhooks).set({ secret }).where(eq(webhooks.id, id)).returning().get();
  return { webhook: toWebhook(row, latestDeliveries(ctx.db, row.id, 1)[0]), secret };
}

export function deleteWebhook(ctx: DbConfigCtx, userId: string, id: string): void {
  findWebhook(ctx, userId, id);
  ctx.db.delete(webhooks).where(eq(webhooks.id, id)).run();
}
