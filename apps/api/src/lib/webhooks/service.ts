import type { WebhookDelivery, WebhookDeliveryEvent, WebhookEvent, WebhookPayload } from "@risu/shared/webhook";
import type { NotifyCtx } from "../../context";
import type { WebhookDeliveryRow, WebhookRow } from "../../db/schema";
import type { PinnedRequest } from "../http/outbound/pinnedFetch";
import type { Lookup } from "../http/outbound/targets";
import { and, asc, eq, getTableColumns, inArray, lte, ne, sql } from "drizzle-orm";
import { user as userTable, webhookDeliveries, webhooks } from "../../db/schema";
import { isBanned } from "../auth/permissions";
import { createPinnedFetch } from "../http/outbound/pinnedFetch";
import { resolveHost } from "../http/outbound/targets";
import { attempt } from "./attempt";
import { logAttempt, maxAttempts, pruneDeliveries, recordOutcome, retryDelaysSeconds } from "./outcome";
import { findWebhook, toDelivery } from "./webhooks";

/** A banned user's deliveries wait this long before the next look */
const bannedRecheckMs = 10 * 60 * 1000;
const pollMs = 5000;
const batchSize = 20;
/** Of one webhook in one batch: the next batch waits for the slowest receiver, so one with many deliveries must not fill it */
const batchPerWebhook = 3;
/** How long shutdown waits for deliveries in flight; what is not done by then stays pending and is sent after the restart */
export const stopTimeoutMs = 5000;

export interface WebhookServiceDeps {
  /** Replaces the real transport (createPinnedFetch) in tests */
  fetch?: (url: string, init: PinnedRequest) => Promise<Response>;
  lookup?: Lookup;
  now?: () => Date;
  /** Send right after an event instead of waiting for the next poll; tests turn it off and call `processDue` */
  autoRun?: boolean;
}

export interface WebhookEmit {
  event: WebhookEvent;
  /** Whose webhooks get it: the users the change concerns, never anyone else */
  userIds: readonly string[];
  /** The `data` of the payload: an id and the minimum a receiver needs to fetch the rest */
  data: WebhookPayload["data"];
}

export function createWebhookService(ctx: NotifyCtx, deps: WebhookServiceDeps = {}) {
  const lookup = deps.lookup ?? resolveHost;
  const transport = { config: ctx.config.webhooks, lookup, send: deps.fetch ?? createPinnedFetch({ allowPrivate: ctx.config.webhooks.allow_private_targets }, lookup) };
  const now = deps.now ?? (() => new Date());
  const autoRun = deps.autoRun ?? true;
  let timer: ReturnType<typeof setInterval> | undefined;
  let running: Promise<void> | undefined;
  let stopping = false;

  const { db, log } = ctx;
  const logFailure = (error: unknown) => log.error("webhooks", "Sending webhooks failed", { error });

  function enqueue(webhookId: string, event: WebhookDeliveryEvent, data: WebhookPayload["data"]): WebhookDeliveryRow {
    const at = now();
    const payload: WebhookPayload = { event, occurredAt: at.toISOString(), data };
    return db.insert(webhookDeliveries).values({ webhookId, event, payload: JSON.stringify(payload), nextAttemptAt: at, createdAt: at }).returning().get();
  }

  /** When to try again after the given number of attempts */
  function retryAt(attempts: number): Date {
    return new Date(now().getTime() + retryDelaysSeconds[Math.min(attempts, retryDelaysSeconds.length) - 1]! * 1000);
  }

  /** Sends a delivery once and records the outcome; `once` (the test button) never retries or counts towards the pause */
  async function run(hook: WebhookRow, delivery: WebhookDeliveryRow, once = false): Promise<WebhookDeliveryRow> {
    const result = await attempt(transport, hook, delivery, now());
    const attempts = delivery.attempts + 1;
    const succeeded = result.error === null;
    const giveUp = !succeeded && (once || !result.retry || attempts >= maxAttempts);
    const updated = db
      .update(webhookDeliveries)
      .set({
        attempts,
        httpStatus: result.httpStatus,
        durationMs: result.durationMs,
        error: result.error,
        status: succeeded ? "success" : giveUp ? "failed" : "pending",
        finishedAt: succeeded || giveUp ? now() : null,
        nextAttemptAt: succeeded || giveUp ? delivery.nextAttemptAt : retryAt(attempts),
      })
      .where(eq(webhookDeliveries.id, delivery.id))
      .returning()
      .get();
    logAttempt(log, hook, delivery, result, { attempts, succeeded, giveUp, once });
    if (!once && (succeeded || giveUp)) {
      recordOutcome(ctx, hook, succeeded, now());
    }
    pruneDeliveries(db, hook.id);
    return updated;
  }

  /** The deliveries to look at next: the oldest due of every webhook first, then the second of each, and so on */
  function dueBatch(): WebhookDeliveryRow[] {
    const ranked = db
      .select({ id: webhookDeliveries.id, rank: sql<number>`row_number() over (partition by ${webhookDeliveries.webhookId} order by ${webhookDeliveries.nextAttemptAt}, ${webhookDeliveries.createdAt})`.as("rank") })
      .from(webhookDeliveries)
      // Pings belong to the test button, which sends them itself, once
      .where(and(eq(webhookDeliveries.status, "pending"), ne(webhookDeliveries.event, "ping"), lte(webhookDeliveries.nextAttemptAt, now())))
      .as("ranked");
    return db
      .select(getTableColumns(webhookDeliveries))
      .from(ranked)
      .innerJoin(webhookDeliveries, eq(webhookDeliveries.id, ranked.id))
      .where(lte(ranked.rank, batchPerWebhook))
      .orderBy(asc(ranked.rank), asc(webhookDeliveries.nextAttemptAt))
      .limit(batchSize)
      .all();
  }

  /**
   * Decides what happens to each delivery of the batch and writes it down, before anything is sent: a delivery to send
   * counts its attempt and gets the time of the next one. So nothing is sent (over and over) while the database cannot
   * be written, and a crash halfway does not send it again at once. Returns the ones to send, as they were before.
   */
  function claim(due: WebhookDeliveryRow[]): { hook: WebhookRow; delivery: WebhookDeliveryRow }[] {
    return db.transaction((tx) => {
      // The webhooks and their owners of the whole batch in two queries, not two per delivery
      const hooks = new Map(tx.select().from(webhooks).where(inArray(webhooks.id, due.map((delivery) => delivery.webhookId))).all().map((hook) => [hook.id, hook]));
      const owners = new Map(tx.select().from(userTable).where(inArray(userTable.id, [...hooks.values()].map((hook) => hook.userId))).all().map((owner) => [owner.id, owner]));
      return due.flatMap((delivery) => {
        const update = (values: Partial<WebhookDeliveryRow>) => tx.update(webhookDeliveries).set(values).where(eq(webhookDeliveries.id, delivery.id)).run();
        const hook = hooks.get(delivery.webhookId)!;
        const owner = owners.get(hook.userId);
        if (!hook.active) {
          update({ status: "failed", error: "webhook_disabled", finishedAt: now() });
          return [];
        }
        if (!owner || isBanned(owner, now())) {
          update({ nextAttemptAt: new Date(now().getTime() + bannedRecheckMs) });
          return [];
        }
        update({ attempts: delivery.attempts + 1, nextAttemptAt: retryAt(delivery.attempts + 1) });
        return [{ hook, delivery }];
      });
    });
  }

  async function sendDue(): Promise<void> {
    const due = stopping ? [] : dueBatch();
    if (due.length === 0) {
      return;
    }
    await Promise.all(claim(due).map(({ hook, delivery }) => run(hook, delivery).catch(logFailure)));
    await sendDue();
  }

  /** Sends everything that is due; calls overlap safely (a second call waits for the running one) */
  function processDue(): Promise<void> {
    const mine: Promise<void> = (running ?? Promise.resolve()).then(sendDue).finally(() => {
      // A call chained behind this one may still be sending; forgetting it would let the next call run beside it
      if (running === mine) {
        running = undefined;
      }
    });
    running = mine;
    return mine;
  }

  return {
    /** Queues the event for every active webhook of the users that wants it (banned users' webhooks are skipped) */
    emit(emit: WebhookEmit): void {
      if (!ctx.config.webhooks.enabled || emit.userIds.length === 0) {
        return;
      }
      const hooks = db.select().from(webhooks).where(and(inArray(webhooks.userId, [...new Set(emit.userIds)]), eq(webhooks.active, true))).all();
      const owners = new Map(db.select().from(userTable).where(inArray(userTable.id, hooks.map((hook) => hook.userId))).all().map((owner) => [owner.id, owner]));
      let queued = 0;
      for (const hook of hooks) {
        const owner = owners.get(hook.userId);
        if (hook.events.includes(emit.event) && owner && !isBanned(owner, now())) {
          enqueue(hook.id, emit.event, emit.data);
          queued += 1;
        }
      }
      ctx.log.debug("webhooks", "Webhook event", { event: emit.event, users: emit.userIds.length, activeWebhooks: hooks.length, queued });
      if (queued > 0 && autoRun && !stopping) {
        void processDue().catch(logFailure);
      }
    },

    /** The test button: one ping, sent right away without retries; the result is returned and shows up in the history */
    async sendTest(userId: string, webhookId: string): Promise<WebhookDelivery> {
      const hook = findWebhook(ctx, userId, webhookId);
      const delivery = enqueue(hook.id, "ping", { id: hook.id, message: "ping" });
      return toDelivery(await run(hook, delivery, true));
    },

    processDue,

    /** Starts the worker: also picks up whatever was still pending when the server last stopped */
    start(): void {
      if (timer || !ctx.config.webhooks.enabled) {
        return;
      }
      timer = setInterval(() => void processDue().catch(logFailure), pollMs);
      timer.unref();
      void processDue().catch(logFailure);
    },

    /** Picks up nothing new and waits for the deliveries in flight, at most `timeoutMs` */
    async stop(timeoutMs = stopTimeoutMs): Promise<void> {
      stopping = true;
      clearInterval(timer);
      timer = undefined;
      let wait: ReturnType<typeof setTimeout> | undefined;
      const timedOut = new Promise<void>((resolve) => {
        wait = setTimeout(resolve, timeoutMs);
      });
      await Promise.race([running?.catch(() => {}), timedOut]);
      clearTimeout(wait);
    },
  };
}

export type WebhookService = ReturnType<typeof createWebhookService>;
