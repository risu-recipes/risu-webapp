import type { AppContext } from "../../context";
import type { PinnedGetRequest } from "../http/outbound/pinnedFetch";
import type { Lookup } from "../http/outbound/targets";
import type { AiErrorCode } from "./aiError";
import type { AiConnection, ProviderAdapter, ProviderRequest } from "./providers/provider";
import { Buffer } from "node:buffer";
import { setTimeout as wait } from "node:timers/promises";
import { branding } from "@risu/shared/branding";
import { readCapped } from "../http/cappedBody";
import { CodedHttpException } from "../http/errors";
import { createPinnedGet } from "../http/outbound/pinnedFetch";
import { checkTarget, resolveHost, TargetError } from "../http/outbound/targets";
import { isObject } from "../json";
import { AiError } from "./aiError";

/** Models on a home server may take minutes for a photo */
const askTimeoutMs = 5 * 60 * 1000;
const listTimeoutMs = 15 * 1000;
const maxAnswerBytes = 8 * 1024 * 1024;
const maxLoggedLength = 300;
/** Overloaded, the second one is Anthropic's. Not 429: another try would use up more of the limit */
const overloaded = [503, 529];
const defaultRetryDelaysMs = [2000, 8000];

interface SendOptions {
  signal?: AbortSignal;
  /** For the log; nothing about the content */
  details?: { model: string; files: number };
  /** Easier to answer, for the further tries at an overloaded provider */
  plainRequest?: ProviderRequest;
}

export interface AiTransportDeps {
  /** For tests */
  fetch?: (url: string, init: PinnedGetRequest) => Promise<Response>;
  lookup?: Lookup;
  retryDelaysMs?: readonly number[];
}

const codeByStatus: Record<number, AiErrorCode> = { 401: "ai_key_refused", 402: "ai_out_of_credit", 403: "ai_key_refused", 408: "ai_busy", 413: "ai_failed", 429: "ai_rate_limited", 503: "ai_busy", 529: "ai_busy" };

function codeOf(adapter: ProviderAdapter, status: number, answer: unknown): AiErrorCode {
  return adapter.refusalOf?.(status, answer) ?? codeByStatus[status] ?? (status >= 500 ? "ai_provider_error" : status >= 400 ? "ai_model_refused" : "ai_unreachable");
}

/** OpenAI, Anthropic and Google answer `{ error: { message } }`, Ollama sometimes `{ error: "..." }`; Google at times wraps it in a list. Without the key, which a server may repeat */
function messageOf(answer: unknown, apiKey: string | null): string | undefined {
  const body: unknown = Array.isArray(answer) ? answer[0] : answer;
  const error = isObject(body) ? body.error : undefined;
  const message = isObject(error) ? error.message : error;
  return typeof message === "string" ? (apiKey ? message.replaceAll(apiKey, "***") : message).slice(0, maxLoggedLength) : undefined;
}

function parseJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
}

function targetRefusal(error: TargetError): CodedHttpException {
  switch (error.code) {
    case "unresolvable":
      return new AiError("ai_unreachable");
    case "blocked_target":
      return new CodedHttpException(400, "blocked_target", "This address is not allowed");
    case "invalid_url":
    case "scheme_not_allowed":
      return new CodedHttpException(400, "invalid_url", "Enter an http or https address; one on the internet needs https");
  }
}

/** Never follows redirects, as they would carry the key along */
export function createAiTransport({ log }: Pick<AppContext, "log">, deps: AiTransportDeps = {}) {
  const lookup = deps.lookup ?? resolveHost;

  async function sendOnce(connection: AiConnection, request: ProviderRequest, signal?: AbortSignal): Promise<{ status: number; answer: unknown }> {
    // Only an admin enters an address, often of a server at home
    const policy = { allowPrivate: connection.provider === "custom" };
    const fetch = deps.fetch ?? createPinnedGet(policy, lookup);
    const body = request.body === undefined ? undefined : JSON.stringify(request.body);
    const timeout = AbortSignal.timeout(body === undefined ? listTimeoutMs : askTimeoutMs);
    try {
      await checkTarget(request.url, policy, lookup);
      const response = await fetch(request.url, {
        method: body === undefined ? "GET" : "POST",
        body,
        headers: {
          "user-agent": branding.dockerImage,
          "accept": "application/json",
          ...(body === undefined ? {} : { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) }),
          ...request.headers,
        },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      return { status: response.status, answer: parseJson(await readCapped(response, maxAnswerBytes, () => new AiError("ai_failed"))) };
    } catch (error) {
      if (error instanceof CodedHttpException) {
        throw error;
      }
      if (error instanceof TargetError) {
        throw targetRefusal(error);
      }
      if (!signal?.aborted) {
        log.warn("ai", "The AI provider could not be reached", { provider: connection.provider, reason: timeout.aborted ? "timeout" : (error as Error).message });
      }
      throw new AiError("ai_unreachable");
    }
  }

  /** Throws AiError, or `blocked_target` and `invalid_url` for the admin's own address */
  return async function send(connection: AiConnection, adapter: ProviderAdapter, request: ProviderRequest, { signal, details, plainRequest }: SendOptions = {}): Promise<unknown> {
    const startedAt = performance.now();
    let tries = 1;
    let { status, answer } = await sendOnce(connection, request, signal);
    for (const delay of deps.retryDelaysMs ?? defaultRetryDelaysMs) {
      if (!overloaded.includes(status)) break;
      await wait(delay, undefined, { signal }).catch(() => {
        throw new AiError("ai_unreachable");
      });
      tries++;
      ({ status, answer } = await sendOnce(connection, plainRequest ?? request, signal));
    }
    const facts = { provider: connection.provider, ...details, ...(request.body === undefined ? {} : { kilobytes: Math.ceil(JSON.stringify(request.body).length / 1024) }), seconds: Math.round((performance.now() - startedAt) / 100) / 10, tries };
    if (status >= 200 && status < 300) {
      log.info("ai", "The AI provider answered", facts);
      return answer;
    }
    const code = codeOf(adapter, status, answer);
    // A provider may repeat part of a refused key
    log.warn("ai", "The AI provider refused a request", { ...facts, status, reason: code, ...(code === "ai_key_refused" ? {} : { message: messageOf(answer, connection.apiKey) }) });
    throw new AiError(code);
  };
}
