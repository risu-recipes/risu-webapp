import type { ApiError, ErrorCode } from "@risu/shared/errors";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";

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

  constructor(status: ContentfulStatusCode, code: ErrorCode, message: string) {
    super(status, { message });
    this.code = code;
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

/** Turns anything a route throws into the shared error shape */
export function errorHandler(error: Error, c: Context) {
  if (error instanceof ZodError) {
    const issues = error.issues.map((issue) => ({ path: issue.path.map((part) => (typeof part === "symbol" ? String(part) : part)), message: issue.message }));
    return errorResponse(c, 400, { error: "validation_failed", message: "The request is not valid", issues });
  }
  if (error instanceof HTTPException) {
    const status = error.status as ContentfulStatusCode;
    const code = error instanceof CodedHttpException ? error.code : errorCodeForStatus(status);
    // Messages of server errors may leak details, so those stay generic (unless we named the cause ourselves)
    return errorResponse(c, status, { error: code, ...(code !== "internal" && error.message ? { message: error.message } : {}) });
  }
  console.error(error);
  return errorResponse(c, 500, { error: "internal" });
}
