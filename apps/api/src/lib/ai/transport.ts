import type { AppContext } from "../../context";
import type { PinnedGetRequest } from "../http/outbound/pinnedFetch";
import type { Lookup, TargetErrorCode } from "../http/outbound/targets";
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
import { quotesOneOf } from "./quotesOneOf";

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
  /** What people wrote. A refusal that repeats it is logged without its message */
  texts?: readonly string[];
  /** Without the schema: for a provider that refuses it, and easier to answer for an overloaded one */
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

/** OpenAI, Anthropic and Google answer `{ error: { message } }`, Ollama sometimes `{ error: "..." }`; Google at times wraps it in a list. Without the key and what people sent, which a server may repeat */
function messageOf(answer: unknown, apiKey: string | null, texts: readonly string[]): string | undefined {
  const body: unknown = Array.isArray(answer) ? answer[0] : answer;
  const error = isObject(body) ? body.error : undefined;
  const message = isObject(error) ? error.message : error;
  if (typeof message !== "string") {
    return undefined;
  }
  const shown = (apiKey ? message.replaceAll(apiKey, "***") : message).slice(0, maxLoggedLength);
  return quotesOneOf(texts, shown) ? "[left out, as it repeats the request]" : shown;
}

function parseJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
}

function targetRefusal(code: Exclude<TargetErrorCode, "unresolvable">): CodedHttpException {
  switch (code) {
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

  async function sendOnce({ provider }: AiConnection, { url, headers }: ProviderRequest, body: string | undefined, signal: AbortSignal | undefined, facts: () => object): Promise<{ status: number; answer: unknown }> {
    // Only an admin enters an address, often of a server at home
    const policy = { allowPrivate: provider === "custom" };
    const fetch = deps.fetch ?? createPinnedGet(policy, lookup);
    const timeout = AbortSignal.timeout(body === undefined ? listTimeoutMs : askTimeoutMs);
    try {
      await checkTarget(url, policy, lookup);
      const response = await fetch(url, {
        method: body === undefined ? "GET" : "POST",
        body,
        headers: {
          "user-agent": branding.dockerImage,
          "accept": "application/json",
          ...(body === undefined ? {} : { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) }),
          ...headers,
        },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      return { status: response.status, answer: parseJson(await readCapped(response, maxAnswerBytes, () => new AiError("ai_failed"))) };
    } catch (error) {
      if (error instanceof CodedHttpException) {
        throw error;
      }
      if (error instanceof TargetError && error.code !== "unresolvable") {
        throw targetRefusal(error.code);
      }
      if (!signal?.aborted) {
        log.warn("ai", "The AI provider could not be reached", { ...facts(), reason: timeout.aborted ? "timeout" : (error as Error).message });
      }
      throw new AiError("ai_unreachable");
    }
  }

  /** Throws AiError, or `blocked_target` and `invalid_url` for the admin's own address */
  return async function send(connection: AiConnection, adapter: ProviderAdapter, request: ProviderRequest, { signal, details, texts = [], plainRequest }: SendOptions = {}): Promise<unknown> {
    const startedAt = performance.now();
    const delays = [...(deps.retryDelaysMs ?? defaultRetryDelaysMs)];
    const bodyOf = ({ body }: ProviderRequest) => (body === undefined ? undefined : JSON.stringify(body));
    let current = request;
    let body = bodyOf(current);
    let tries = 0;
    const facts = () => ({
      provider: connection.provider,
      ...details,
      ...(body === undefined ? {} : { kilobytes: Math.ceil(Buffer.byteLength(body) / 1024) }),
      seconds: Math.round((performance.now() - startedAt) / 100) / 10,
      tries,
    });
    const goPlain = () => {
      if (!plainRequest || current === plainRequest) return false;
      current = plainRequest;
      body = bodyOf(current);
      return true;
    };
    while (true) {
      tries++;
      const { status, answer } = await sendOnce(connection, current, body, signal, facts);
      if (status >= 200 && status < 300) {
        log.info("ai", "The AI provider answered", facts());
        return answer;
      }
      const delay = overloaded.includes(status) ? delays.shift() : undefined;
      if (delay !== undefined) {
        await wait(delay, undefined, { signal }).catch(() => {
          throw new AiError("ai_unreachable");
        });
        goPlain();
        continue;
      }
      const code = codeOf(adapter, status, answer);
      // A provider may repeat part of a refused key
      log.warn("ai", "The AI provider refused a request", { ...facts(), status, reason: code, ...(code === "ai_key_refused" ? {} : { message: messageOf(answer, connection.apiKey, texts) }) });
      // Some refuse the format, but follow the schema in the text
      if (code !== "ai_model_refused" || !goPlain()) {
        throw new AiError(code);
      }
    }
  };
}
