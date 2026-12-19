import type { WebhookDelivery, WebhookDeliveryEvent, WebhookEvent, WebhookPayload } from "@risu/shared/webhook";
import type { AppContext } from "../../context";
import type { WebhookDeliveryRow, WebhookRow } from "../../db/schema";
import type { PinnedRequest } from "./pinnedFetch";
import type { Lookup } from "./targets";
import { branding } from "@risu/shared/branding";
import { webhookHeaders } from "@risu/shared/webhook";
import { and, asc, eq, inArray, lte, ne } from "drizzle-orm";
import { user as userTable, webhookDeliveries, webhooks } from "../../db/schema";
import { isBanned } from "../auth/permissions";
import { notify } from "../notifications/notify";
import { createPinnedFetch } from "./pinnedFetch";
import { signPayload } from "./signature";
import { checkTarget, resolveHost, TargetError } from "./targets";
import { deliveriesKept, findWebhook, toDelivery } from "./webhooks";

type Ctx = Pick<AppContext, "db" | "config" | "live" | "mailer" | "log">;

/** Seconds to wait after the first, second, ... failed attempt; one more attempt follows each */
export const retryDelaysSeconds = [10, 60, 300, 1800];
export const maxAttempts = retryDelaysSeconds.length + 1;
/** Failed deliveries (retries used up) in a row after which a webhook switches itself off */
export const disableAfterFailures = 10;
/** A banned user's deliveries wait this long before the next look */
const bannedRecheckMs = 10 * 60 * 1000;
const pollMs = 5000;
const batchSize = 20;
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

function hostOf(url: string): string | undefined {
  try {
    return new URL(url).host;
  } catch {
    return undefined;
  }
}

export function createWebhookService(ctx: Ctx, deps: WebhookServiceDeps = {}) {
  const send = deps.fetch ?? createPinnedFetch({ allowPrivate: ctx.config.webhooks.allow_private_targets }, deps.lookup ?? resolveHost);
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

  /** Keeps the newest finished deliveries of a webhook; pending ones are the queue and stay */
  function prune(webhookId: string): void {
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

  /** One HTTP attempt: the target is checked first, a refusal or a failure comes back as an error code */
  async function attempt(hook: WebhookRow, delivery: WebhookDeliveryRow): Promise<{ httpStatus: number | null; durationMs: number; error: string | null; retry: boolean }> {
    const started = Date.now();
    const elapsed = () => Date.now() - started;
    const refused = (error: TargetError) => ({ httpStatus: null, durationMs: elapsed(), error: error.code === "unresolvable" ? "unresolvable" : "blocked_target", retry: error.code === "unresolvable" });
    try {
      await checkTarget(hook.url, { allowPrivate: ctx.config.webhooks.allow_private_targets }, deps.lookup ?? resolveHost);
    } catch (error) {
      if (error instanceof TargetError) {
        return refused(error);
      }
      throw error;
    }
    const timestamp = Math.floor(now().getTime() / 1000);
    try {
      const response = await send(hook.url, {
        method: "POST",
        // A redirect could lead somewhere the check above did not look at
        redirect: "manual",
        signal: AbortSignal.timeout(ctx.config.webhooks.timeout_seconds * 1000),
        headers: {
          "content-type": "application/json",
          "user-agent": `${branding.dockerImage}-webhooks`,
          [webhookHeaders.event]: delivery.event,
          [webhookHeaders.delivery]: delivery.id,
          [webhookHeaders.timestamp]: String(timestamp),
          [webhookHeaders.signature]: signPayload(hook.secret, timestamp, delivery.payload),
        },
        body: delivery.payload,
      });
      await response.body?.cancel();
      const ok = response.status >= 200 && response.status < 300;
      return { httpStatus: response.status, durationMs: elapsed(), error: ok ? null : `http_${response.status}`, retry: !ok };
    } catch (error) {
      // The transport checks the addresses again when it connects (DNS rebinding)
      if (error instanceof TargetError) {
        return refused(error);
      }
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      return { httpStatus: null, durationMs: elapsed(), error: timedOut ? "timeout" : "network_error", retry: true };
    }
  }

  /** Runs one attempt of a delivery and records the outcome; `once` (the test button) never retries or counts towards the pause */
  async function run(delivery: WebhookDeliveryRow, once = false, known?: { hooks: Map<string, WebhookRow>; owners: Map<string, typeof userTable.$inferSelect> }): Promise<WebhookDeliveryRow> {
    const hook = known ? known.hooks.get(delivery.webhookId) : db.select().from(webhooks).where(eq(webhooks.id, delivery.webhookId)).get();
    if (!hook) {
      return delivery;
    }
    if (!once) {
      const owner = known ? known.owners.get(hook.userId) : db.select().from(userTable).where(eq(userTable.id, hook.userId)).get();
      if (!hook.active) {
        return db.update(webhookDeliveries).set({ status: "failed", error: "webhook_disabled", finishedAt: now() }).where(eq(webhookDeliveries.id, delivery.id)).returning().get();
      }
      if (!owner || isBanned(owner, now())) {
        return db.update(webhookDeliveries).set({ nextAttemptAt: new Date(now().getTime() + bannedRecheckMs) }).where(eq(webhookDeliveries.id, delivery.id)).returning().get();
      }
    }
    const result = await attempt(hook, delivery);
    const attempts = delivery.attempts + 1;
    const finishedNow = now();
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
        finishedAt: succeeded || giveUp ? finishedNow : null,
        nextAttemptAt: succeeded || giveUp ? delivery.nextAttemptAt : new Date(finishedNow.getTime() + retryDelaysSeconds[attempts - 1]! * 1000),
      })
      .where(eq(webhookDeliveries.id, delivery.id))
      .returning()
      .get();
    logAttempt(hook, delivery, result, { attempts, succeeded, giveUp, once });
    if (!once && (succeeded || giveUp)) {
      recordOutcome(hook, succeeded);
    }
    prune(hook.id);
    return updated;
  }

  /** Status, error and timing only: the payload and the full URL (which may carry a token) stay out of the log */
  function logAttempt(hook: WebhookRow, delivery: WebhookDeliveryRow, result: { httpStatus: number | null; durationMs: number; error: string | null }, outcome: { attempts: number; succeeded: boolean; giveUp: boolean; once: boolean }): void {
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

  function recordOutcome(hook: WebhookRow, succeeded: boolean): void {
    if (succeeded) {
      db.update(webhooks).set({ consecutiveFailures: 0 }).where(eq(webhooks.id, hook.id)).run();
      return;
    }
    const failures = (db.select({ n: webhooks.consecutiveFailures }).from(webhooks).where(eq(webhooks.id, hook.id)).get()?.n ?? 0) + 1;
    const pause = failures >= disableAfterFailures;
    db.update(webhooks)
      .set({ consecutiveFailures: failures, ...(pause ? { active: false, disabledReason: "failures" as const } : {}) })
      .where(eq(webhooks.id, hook.id))
      .run();
    if (pause) {
      log.warn("webhooks", "Webhook paused after failed deliveries in a row", { webhookId: hook.id, userId: hook.userId, failures });
      db.update(webhookDeliveries)
        .set({ status: "failed", error: "webhook_disabled", finishedAt: now() })
        .where(and(eq(webhookDeliveries.webhookId, hook.id), eq(webhookDeliveries.status, "pending")))
        .run();
      // Otherwise the owner finds out only by looking at the list; `notify` skips a banned owner
      notify(ctx, [hook.userId], "webhook_paused", { webhookId: hook.id, host: hostOf(hook.url) ?? "" });
    }
  }

  async function processDueOnce(): Promise<void> {
    if (stopping) {
      return;
    }
    const due = db
      .select()
      .from(webhookDeliveries)
      // Pings belong to the test button, which sends them itself, once
      .where(and(eq(webhookDeliveries.status, "pending"), ne(webhookDeliveries.event, "ping"), lte(webhookDeliveries.nextAttemptAt, now())))
      .orderBy(asc(webhookDeliveries.nextAttemptAt))
      .limit(batchSize)
      .all();
    // The webhooks and their owners of the whole batch in two queries, not two per delivery
    const hooks = new Map(due.length === 0 ? [] : db.select().from(webhooks).where(inArray(webhooks.id, [...new Set(due.map((delivery) => delivery.webhookId))])).all().map((hook) => [hook.id, hook]));
    const owners = new Map(hooks.size === 0 ? [] : db.select().from(userTable).where(inArray(userTable.id, [...new Set([...hooks.values()].map((hook) => hook.userId))])).all().map((owner) => [owner.id, owner]));
    await Promise.all(due.map((delivery) => run(delivery, false, { hooks, owners }).catch(logFailure)));
    if (due.length === batchSize) {
      await processDueOnce();
    }
  }

  /** Sends everything that is due; calls overlap safely (a second call waits for the running one) */
  function processDue(): Promise<void> {
    const mine: Promise<void> = (running ?? Promise.resolve()).then(processDueOnce).finally(() => {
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
      let queued = false;
      for (const hook of hooks) {
        const owner = owners.get(hook.userId);
        if (hook.events.includes(emit.event) && owner && !isBanned(owner, now())) {
          enqueue(hook.id, emit.event, emit.data);
          queued = true;
        }
      }
      if (queued && autoRun && !stopping) {
        void processDue().catch(logFailure);
      }
    },

    /** The test button: one ping, sent right away without retries; the result is returned and shows up in the history */
    async sendTest(userId: string, webhookId: string): Promise<WebhookDelivery> {
      const hook = findWebhook(ctx, userId, webhookId);
      const delivery = enqueue(hook.id, "ping", { id: hook.id, message: "ping" });
      return toDelivery(await run(delivery, true));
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
