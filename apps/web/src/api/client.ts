import type { ApiErrorIssue } from "@risu/shared/errors";
import { isApiError } from "@risu/shared/errors";

/** code is our ErrorCode or Better Auth's; "network" with status 0 means unreachable */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly issues: ApiErrorIssue[] | undefined;
  /** Seconds to wait before trying again, from a 429's `Retry-After` */
  readonly retryAfter: number | undefined;

  constructor(status: number, code: string | undefined, message: string, issues?: ApiErrorIssue[], retryAfter?: number) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.issues = issues;
    this.retryAfter = retryAfter;
  }
}

export function isApiRequestError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError;
}

/** Only whole positive delays count; Better Auth puts retryAfter in the body */
export function parseRetryAfter(value: unknown): number | undefined {
  const seconds = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

/** Better Auth's client only passes the body, so the server repeats the 429 wait there (retryAfter) */
export function toRequestError(status: number, body: unknown, fallbackMessage = `Request failed (${status})`, headers?: Headers): ApiRequestError {
  const fromBody = typeof body === "object" && body !== null ? (body as { retryAfter?: unknown }).retryAfter : undefined;
  const retryAfter = parseRetryAfter(headers?.get("Retry-After")) ?? parseRetryAfter(fromBody);
  if (isApiError(body)) {
    return new ApiRequestError(status, body.error, body.message ?? fallbackMessage, body.issues, retryAfter);
  }
  if (typeof body === "object" && body !== null) {
    const { message, code } = body as { message?: unknown; code?: unknown };
    return new ApiRequestError(status, typeof code === "string" ? code : undefined, typeof message === "string" ? message : fallbackMessage, undefined, retryAfter);
  }
  return new ApiRequestError(status, undefined, fallbackMessage, undefined, retryAfter);
}

export const apiBase = "/api/v1";

type QueryValue = string | number | boolean | undefined;

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** JSON-encoded, except a Blob or a form, sent as is */
  body?: unknown;
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

function withQuery(path: string, query: RequestOptions["query"]): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }
  const text = params.toString();
  return text ? `${apiBase}${path}?${text}` : `${apiBase}${path}`;
}

function requestInit({ method = "GET", body, signal, headers: extra }: RequestOptions): RequestInit {
  const headers: Record<string, string> = { ...extra };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    // The browser names the type itself, with the boundary
    payload = body;
  } else if (body instanceof Blob) {
    headers["Content-Type"] = body.type || "application/octet-stream";
    payload = body;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  return { method, signal, headers, body: payload };
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

let sessionRejected: (() => void) | null = null;

/** Fires on 401/403 or when the live stream gives up, as the session may have ended */
export function onSessionRejected(handler: () => void): () => void {
  sessionRejected = handler;
  return () => {
    if (sessionRejected === handler) sessionRejected = null;
  };
}

export function reportSessionRejected(): void {
  sessionRejected?.();
}

async function orNetworkError<T>(answer: Promise<T>): Promise<T> {
  try {
    return await answer;
  } catch (error) {
    if ((error as { name?: unknown } | null)?.name === "AbortError") throw error;
    throw new ApiRequestError(0, "network", "The server could not be reached");
  }
}

let runningWrites = 0;

/** True while something is still being sent; reloading the app would end it */
export const isWriting = (): boolean => runningWrites > 0;

export async function send<T>(url: string, init: RequestInit, read: (response: Response) => Promise<T>): Promise<T> {
  const isWrite = (init.method ?? "GET") !== "GET";
  if (isWrite) runningWrites++;
  try {
    const response = await orNetworkError(fetch(url, { ...init, credentials: "include" }));
    if (response.ok) return await orNetworkError(read(response));
    if (response.status === 401 || response.status === 403) reportSessionRejected();
    throw toRequestError(response.status, await readBody(response).catch(() => undefined), undefined, response.headers);
  } finally {
    if (isWrite) runningWrites--;
  }
}

/** A silently dead connection would keep a page loading for minutes */
export const readLimitMs = 30_000;

/** Ends with the caller's signal or after `readLimitMs`. Joined by hand, as `AbortSignal.any` needs Safari 17.4 */
function limitedSignal(caller?: AbortSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("No answer in time", "TimeoutError")), readLimitMs);
  const follow = () => controller.abort(caller?.reason);
  if (caller?.aborted) follow();
  caller?.addEventListener("abort", follow);
  const release = () => {
    clearTimeout(timer);
    caller?.removeEventListener("abort", follow);
  };
  return { signal: controller.signal, release };
}

export function requestWithStatus<T>(path: string, options: RequestOptions): Promise<{ status: number; data: T }> {
  return send(withQuery(path, options.query), requestInit(options), async (response) => ({ status: response.status, data: (await readBody(response)) as T }));
}

/** Only reads time out: an abandoned write may still have been saved */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = withQuery(path, options.query);
  const read = (response: Response) => readBody(response) as Promise<T>;
  if (options.method && options.method !== "GET") return send(url, requestInit(options), read);
  const { signal, release } = limitedSignal(options.signal);
  try {
    return await send(url, requestInit({ ...options, signal }), read);
  } finally {
    release();
  }
}
