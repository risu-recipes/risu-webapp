import type { ApiErrorIssue } from "@risu/shared/errors";
import { isApiError } from "@risu/shared/errors";

/**
 * A failed request, whoever answered: our API (`{error, message, issues}`) or Better Auth
 * (`{message, code}`). `code` is our `ErrorCode` or Better Auth's code (e.g. `INVALID_EMAIL_OR_PASSWORD`);
 * `network` with status 0 means the server could not be reached.
 */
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

/** Seconds from a `Retry-After` header (or Better Auth's `retryAfter` in the body); only whole positive delays count */
export function parseRetryAfter(value: unknown): number | undefined {
  const seconds = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

/**
 * Turns an error body of either format into an `ApiRequestError`. `headers` gives the wait of a 429; Better Auth
 * answers are read through its client, which only passes the body, so the server repeats the wait there (`retryAfter`).
 */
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
  /** JSON-encoded, except a `Blob`, which is sent as it is with its own type (uploads) */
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
  if (body instanceof Blob) {
    headers["Content-Type"] = body.type || "application/octet-stream";
    payload = body;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  return { method, signal, headers, body: payload, credentials: "include" };
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => "");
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

/**
 * Called when the API refuses a request (401, 403) or the live stream gives up: the session may have ended
 * elsewhere (logged out on another device, expired, suspended). The auth context reads the session again then.
 * Returns the unsubscribe.
 */
export function onSessionRejected(handler: () => void): () => void {
  sessionRejected = handler;
  return () => {
    if (sessionRejected === handler) sessionRejected = null;
  };
}

export function reportSessionRejected(): void {
  sessionRejected?.();
}

/** One call to `/api/v1`; resolves with the parsed JSON (undefined for an empty answer) or rejects with an `ApiRequestError` */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(withQuery(path, options.query), requestInit(options));
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiRequestError(0, "network", "The server could not be reached");
  }
  const body = await readBody(response);
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) reportSessionRejected();
    throw toRequestError(response.status, body, undefined, response.headers);
  }
  return body as T;
}
