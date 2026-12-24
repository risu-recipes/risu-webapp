import type { AppContext } from "../../context";
import type { WebhookDeliveryRow, WebhookRow } from "../../db/schema";
import type { PinnedRequest } from "../http/outbound/pinnedFetch";
import type { Lookup } from "../http/outbound/targets";
import { branding } from "@risu/shared/branding";
import { webhookHeaders } from "@risu/shared/webhook";
import { checkTarget, TargetError } from "../http/outbound/targets";
import { signPayload } from "./signature";

export interface Transport {
  config: AppContext["config"]["webhooks"];
  /** One request, without following redirects (createPinnedFetch) */
  send: (url: string, init: PinnedRequest) => Promise<Response>;
  lookup: Lookup;
}

export interface AttemptResult {
  httpStatus: number | null;
  durationMs: number;
  /** Null when the receiver took it */
  error: string | null;
  /** Whether another attempt could end better */
  retry: boolean;
}

/** One HTTP attempt: the target is checked first, a refusal or a failure comes back as an error code */
export async function attempt({ config, send, lookup }: Transport, hook: WebhookRow, delivery: WebhookDeliveryRow, now: Date): Promise<AttemptResult> {
  const started = Date.now();
  const elapsed = () => Date.now() - started;
  const refused = (error: TargetError) => ({ httpStatus: null, durationMs: elapsed(), error: error.code === "unresolvable" ? "unresolvable" : "blocked_target", retry: error.code === "unresolvable" });
  try {
    await checkTarget(hook.url, { allowPrivate: config.allow_private_targets }, lookup);
  } catch (error) {
    if (error instanceof TargetError) {
      return refused(error);
    }
    throw error;
  }
  const timestamp = Math.floor(now.getTime() / 1000);
  try {
    const response = await send(hook.url, {
      method: "POST",
      // A redirect could lead somewhere the check above did not look at
      redirect: "manual",
      signal: AbortSignal.timeout(config.timeout_seconds * 1000),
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
