import type { ApiError, ApiErrorIssue, ErrorCode } from "@risu/shared/errors";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Logger } from "../logging/logger";
import { HTTPException } from "hono/http-exception";
import { routePath } from "hono/route";
import { ZodError } from "zod";
import { consoleLogger } from "../logging/logger";

const codeByStatus: Record<number, ErrorCode> = {
  400: "validation_failed",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  413: "payload_too_large",
  422: "validation_failed",
  429: "rate_limited",
};

/** An HTTPException that also names the cause, for clients that react to more than the status */
export class CodedHttpException extends HTTPException {
  readonly code: ErrorCode;
  /** Which fields of the body it is about, sent along so a form can say it there */
  readonly issues: ApiErrorIssue[] | undefined;

  constructor(status: ContentfulStatusCode, code: ErrorCode, message: string, issues?: ApiErrorIssue[]) {
    super(status, { message });
    this.code = code;
    this.issues = issues;
  }
}

/** A 429 that says how long to wait: the error handler sends `retryAfter` (whole seconds) as the `Retry-After` header */
export class RateLimitedException extends CodedHttpException {
  readonly retryAfter: number;

  constructor(retryAfter: number, message = "Too many requests, try again later") {
    super(429, "rate_limited", message);
    this.retryAfter = Math.max(1, Math.ceil(retryAfter));
  }
}

export function errorCodeForStatus(status: number): ErrorCode {
  return codeByStatus[status] ?? "internal";
}

export function errorResponse(c: Context, status: ContentfulStatusCode, body: ApiError) {
  return c.json(body, status);
}

export function notFoundHandler(c: Context) {
  return errorResponse(c, 404, { error: "not_found" });
}

/** Turns anything a route throws into the shared error shape; unexpected errors are logged with their stack */
export function createErrorHandler(log: Logger) {
  return (error: Error, c: Context) => handleError(error, c, log);
}

export const errorHandler = createErrorHandler(consoleLogger);

function handleError(error: Error, c: Context, log: Logger) {
  if (error instanceof ZodError) {
    const issues = error.issues.map((issue) => ({ path: issue.path.map((part) => (typeof part === "symbol" ? String(part) : part)), message: issue.message }));
    return errorResponse(c, 400, { error: "validation_failed", message: "The request is not valid", issues });
  }
  if (error instanceof HTTPException) {
    const status = error.status as ContentfulStatusCode;
    const code = error instanceof CodedHttpException ? error.code : errorCodeForStatus(status);
    const issues = error instanceof CodedHttpException ? error.issues : undefined;
    if (error instanceof RateLimitedException) {
      c.header("Retry-After", String(error.retryAfter));
    }
    // Messages of server errors may leak details, so those stay generic (unless we named the cause ourselves)
    return errorResponse(c, status, { error: code, ...(code !== "internal" && error.message ? { message: error.message } : {}), ...(issues ? { issues } : {}) });
  }
  // The route pattern, not the path: paths can carry tokens (share links, reset links, calendar feeds)
  log.error("http", "Unhandled error", { method: c.req.method, route: routePath(c, -1), error });
  return errorResponse(c, 500, { error: "internal" });
}
