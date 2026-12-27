import type { WebhookDelivery, WebhookDeliveryEvent, WebhookEvent, WebhookPayload } from "@risu/shared/webhook";
import type { NotifyCtx } from "../../context";
import type { WebhookDeliveryRow, WebhookRow } from "../../db/schema";
import type { PinnedRequest } from "../http/outbound/pinnedFetch";
import type { Lookup } from "../http/outbound/targets";
import { and, asc, eq, getTableColumns, inArray, lte, ne, sql } from "drizzle-orm";
import { user as userTable, webhookDeliveries, webhooks } from "../../db/schema";
import { isBanned } from "../auth/permissions";
import { CodedHttpException } from "../http/errors";
import { createPinnedFetch } from "../http/outbound/pinnedFetch";
import { resolveHost } from "../http/outbound/targets";
import { attempt } from "./attempt";
import { logAttempt, maxAttempts, pruneDeliveries, recordOutcome, retryDelaysSeconds } from "./outcome";
import { findWebhook, toDelivery } from "./webhooks";

/** A banned user's deliveries wait this long before the next look */
const bannedRecheckMs = 10 * 60 * 1000;
const pollMs = 5000;
const batchSize = 20;
/** Per webhook: a batch waits for its slowest receiver */
const batchPerWebhook = 3;
/** Unfinished deliveries stay pending and are sent after restart */
export const stopTimeoutMs = 5000;

export interface WebhookServiceDeps {
  /** Replaces the real transport in tests */
  fetch?: (url: string, init: PinnedRequest) => Promise<Response>;
  lookup?: Lookup;
  now?: () => Date;
  /** Send right after an event; tests turn it off and call `processDue` */
  autoRun?: boolean;
}

export interface WebhookEmit {
  event: WebhookEvent;
  /** Only the users the change concerns */
  userIds: readonly string[];
  /** Ids and the minimum needed to fetch the rest */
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

  function retryAt(attempts: number): Date {
    return new Date(now().getTime() + retryDelaysSeconds[Math.min(attempts, retryDelaysSeconds.length) - 1]! * 1000);
  }

  /** `once` (test button) never retries or counts towards the pause. Undefined when the webhook was deleted meanwhile */
  async function run(hook: WebhookRow, delivery: WebhookDeliveryRow, once = false): Promise<WebhookDeliveryRow | undefined> {
    const result = await attempt(transport, hook, delivery, now());
    const attempts = delivery.attempts + 1;
    const succeeded = result.error === null;
    const giveUp = !succeeded && (once || !result.retry || attempts >= maxAttempts);
    const updated: WebhookDeliveryRow | undefined = db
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
    if (!updated) {
      return undefined;
    }
    logAttempt(log, hook, delivery, result, { attempts, succeeded, giveUp, once });
    if (!once && (succeeded || giveUp)) {
      recordOutcome(ctx, hook, succeeded, now());
    }
    pruneDeliveries(db, hook.id);
    return updated;
  }

  /** Round robin: each webhook's oldest first, then each second one */
  function dueBatch(): WebhookDeliveryRow[] {
    const ranked = db
      .select({ id: webhookDeliveries.id, rank: sql<number>`row_number() over (partition by ${webhookDeliveries.webhookId} order by ${webhookDeliveries.nextAttemptAt}, ${webhookDeliveries.createdAt})`.as("rank") })
      .from(webhookDeliveries)
      // The test button sends pings itself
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
   * Records attempt and next time before sending, so nothing repeats if the DB is read-only or we crash. Returns
   * the old rows.
   */
  function claim(due: WebhookDeliveryRow[]): { hook: WebhookRow; delivery: WebhookDeliveryRow }[] {
    return db.transaction((tx) => {
      // Two queries per batch, not per delivery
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

  /** The queue skips test pings, so one the last stop cut off would stay pending for good */
  function failInterruptedTests(): void {
    db.update(webhookDeliveries)
      .set({ status: "failed", error: "interrupted", finishedAt: now() })
      .where(and(eq(webhookDeliveries.status, "pending"), eq(webhookDeliveries.event, "ping")))
      .run();
  }

  /** A second call waits for the running one */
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
    /** Banned users' webhooks are skipped */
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

    /** Sends one ping right away, without retries; it also shows up in the history */
    async sendTest(userId: string, webhookId: string): Promise<WebhookDelivery> {
      const hook = findWebhook(ctx, userId, webhookId);
      const delivery = enqueue(hook.id, "ping", { id: hook.id, message: "ping" });
      const sent = await run(hook, delivery, true);
      if (!sent) {
        throw new CodedHttpException(404, "not_found", "Webhook not found");
      }
      return toDelivery(sent);
    },

    processDue,

    /** Also picks up what was pending at the last stop */
    start(): void {
      if (timer || !ctx.config.webhooks.enabled) {
        return;
      }
      failInterruptedTests();
      timer = setInterval(() => void processDue().catch(logFailure), pollMs);
      timer.unref();
      void processDue().catch(logFailure);
    },

    /** Waits for in-flight deliveries, at most `timeoutMs` */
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
