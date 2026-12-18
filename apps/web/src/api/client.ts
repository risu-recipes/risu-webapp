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

  constructor(status: number, code: string | undefined, message: string, issues?: ApiErrorIssue[]) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

export function isApiRequestError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError;
}

/** Turns an error body of either format into an `ApiRequestError` */
export function toRequestError(status: number, body: unknown, fallbackMessage = `Request failed (${status})`): ApiRequestError {
  if (isApiError(body)) {
    return new ApiRequestError(status, body.error, body.message ?? fallbackMessage, body.issues);
  }
  if (typeof body === "object" && body !== null) {
    const { message, code } = body as { message?: unknown; code?: unknown };
    return new ApiRequestError(status, typeof code === "string" ? code : undefined, typeof message === "string" ? message : fallbackMessage);
  }
  return new ApiRequestError(status, undefined, fallbackMessage);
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
    throw toRequestError(response.status, body);
  }
  return body as T;
}
