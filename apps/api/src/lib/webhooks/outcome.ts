import type { NotifyCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { WebhookDeliveryRow, WebhookRow } from "../../db/schema";
import type { Logger } from "../logging/logger";
import type { AttemptResult } from "./attempt";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { webhookDeliveries, webhooks } from "../../db/schema";
import { notify } from "../notifications/notify";
import { deliveriesKept } from "./webhooks";

/** Seconds to wait after the first, second, ... failed attempt; one more attempt follows each */
export const retryDelaysSeconds = [10, 60, 300, 1800];
export const maxAttempts = retryDelaysSeconds.length + 1;
/** Failed deliveries (retries used up) in a row after which a webhook switches itself off */
export const disableAfterFailures = 10;

/** The full URL may carry a token */
function hostOf(url: string): string | undefined {
  try {
    return new URL(url).host;
  } catch {
    return undefined;
  }
}

/** No payload or full URL (may carry a token) in the log */
export function logAttempt(log: Logger, hook: WebhookRow, delivery: WebhookDeliveryRow, result: AttemptResult, outcome: { attempts: number; succeeded: boolean; giveUp: boolean; once: boolean }): void {
  const fields = {
    webhookId: hook.id,
    deliveryId: delivery.id,
    userId: hook.userId,
    event: delivery.event,
    host: hostOf(hook.url),
    status: result.httpStatus,
    durationMs: result.durationMs,
    attempt: outcome.attempts,
    ...(outcome.once ? { test: true } : {}),
  };
  if (outcome.succeeded) {
    log.info("webhooks", "Webhook delivered", fields);
  } else if (outcome.giveUp) {
    log.warn("webhooks", "Webhook delivery failed", { ...fields, error: result.error });
  } else {
    log.info("webhooks", "Webhook delivery failed, will retry", { ...fields, error: result.error, retryInSeconds: retryDelaysSeconds[outcome.attempts - 1] });
  }
}

export function recordOutcome(ctx: NotifyCtx, hook: WebhookRow, succeeded: boolean, now: Date): void {
  const { db, log } = ctx;
  if (succeeded) {
    db.update(webhooks).set({ consecutiveFailures: 0 }).where(eq(webhooks.id, hook.id)).run();
    return;
  }
  const updated = db.update(webhooks).set({ consecutiveFailures: sql`${webhooks.consecutiveFailures} + 1` }).where(eq(webhooks.id, hook.id)).returning().get();
  const failures = updated?.consecutiveFailures ?? 0;
  // Deliveries can end together: only the first switches it off and notifies
  if (updated?.active && failures >= disableAfterFailures) {
    db.update(webhooks).set({ active: false, disabledReason: "failures" }).where(eq(webhooks.id, hook.id)).run();
    log.warn("webhooks", "Webhook paused after failed deliveries in a row", { webhookId: hook.id, userId: hook.userId, failures });
    db.update(webhookDeliveries)
      .set({ status: "failed", error: "webhook_disabled", finishedAt: now })
      .where(and(eq(webhookDeliveries.webhookId, hook.id), eq(webhookDeliveries.status, "pending")))
      .run();
    // Tells the owner, who would otherwise only find out by looking at the list; `notify` skips a banned owner
    notify(ctx, [hook.userId], "webhook_paused", { webhookId: hook.id, host: hostOf(hook.url) ?? "" });
  }
}

/** Pending ones are the queue and stay */
export function pruneDeliveries(db: Db, webhookId: string): void {
  const finished = db
    .select({ id: webhookDeliveries.id })
    .from(webhookDeliveries)
    .where(and(eq(webhookDeliveries.webhookId, webhookId), ne(webhookDeliveries.status, "pending")))
    .orderBy(asc(webhookDeliveries.createdAt))
    .all();
  const surplus = finished.slice(0, Math.max(0, finished.length - deliveriesKept)).map((row) => row.id);
  if (surplus.length > 0) {
    db.delete(webhookDeliveries).where(inArray(webhookDeliveries.id, surplus)).run();
  }
}
