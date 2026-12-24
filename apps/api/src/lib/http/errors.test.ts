import { isApiError } from "@risu/shared/errors";
import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { createApp } from "../../app";
import { jsonOf } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { createMemoryLogger } from "../../test/memoryLogger";
import { CodedHttpException, createErrorHandler, errorCodeForStatus, notFoundHandler, RateLimitedException } from "./errors";

function appThatThrows(error: unknown, log = createMemoryLogger()) {
  const app = new Hono();
  app.get("/boom/:token", () => {
    throw error;
  });
  app.get("/boom", () => {
    throw error;
  });
  app.notFound(notFoundHandler);
  app.onError(createErrorHandler(log));
  return app;
}

describe("errorCodeForStatus", () => {
  it("maps statuses to codes", () => {
    expect(errorCodeForStatus(401)).toBe("unauthorized");
    expect(errorCodeForStatus(403)).toBe("forbidden");
    expect(errorCodeForStatus(404)).toBe("not_found");
    expect(errorCodeForStatus(409)).toBe("conflict");
    expect(errorCodeForStatus(413)).toBe("payload_too_large");
    expect(errorCodeForStatus(429)).toBe("rate_limited");
    expect(errorCodeForStatus(400)).toBe("validation_failed");
    expect(errorCodeForStatus(502)).toBe("internal");
  });
});

describe("error handling", () => {
  it("keeps the JSON 404 compatible", async () => {
    const response = await appThatThrows(new Error("x")).request("/nothing");
    expect(response.status).toBe(404);
    expect(await jsonOf(response)).toEqual({ error: "not_found" });
  });

  it("maps an HTTPException with its message", async () => {
    const response = await appThatThrows(new HTTPException(409, { message: "Taken" })).request("/boom");
    expect(response.status).toBe(409);
    expect(await jsonOf(response)).toEqual({ error: "conflict", message: "Taken" });
  });

  it("uses the code of a CodedHttpException", async () => {
    const response = await appThatThrows(new CodedHttpException(502, "email_failed", "Could not send")).request("/boom");
    expect(response.status).toBe(502);
    expect(await jsonOf(response)).toEqual({ error: "email_failed", message: "Could not send" });
  });

  it("sends Retry-After in whole seconds for a RateLimitedException", async () => {
    const response = await appThatThrows(new RateLimitedException(299.2, "Slow down")).request("/boom");
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("300");
    expect(await jsonOf(response)).toEqual({ error: "rate_limited", message: "Slow down" });
  });

  it("maps zod errors to validation_failed with the issues", async () => {
    const error = z.object({ name: z.string(), tags: z.array(z.string()) }).safeParse({ tags: [1] }).error!;
    const response = await appThatThrows(error).request("/boom");
    expect(response.status).toBe(400);
    const json = await jsonOf(response);
    expect(isApiError(json)).toBe(true);
    expect(json.error).toBe("validation_failed");
    expect(json.issues).toContainEqual({ path: ["name"], message: expect.any(String) });
    expect(json.issues).toContainEqual({ path: ["tags", 0], message: expect.any(String) });
  });

  it("hides the details of unexpected errors from the client and logs them with the route pattern", async () => {
    const log = createMemoryLogger();
    const response = await appThatThrows(new Error("secret detail"), log).request("/boom/abc123?key=x");
    expect(response.status).toBe(500);
    expect(await jsonOf(response)).toEqual({ error: "internal" });
    expect(log.records).toHaveLength(1);
    expect(log.records[0]).toMatchObject({ level: "error", area: "http", message: "Unhandled error", fields: { method: "GET", route: "/boom/:token", error: { message: "secret detail" } } });
    expect(JSON.stringify(log.records)).not.toContain("abc123");
  });

  it("logs nothing for errors a client caused", async () => {
    const log = createMemoryLogger();
    await appThatThrows(new HTTPException(404, { message: "Not here" }), log).request("/boom");
    expect(log.records).toEqual([]);
  });

  // Hono 5 hands a thrown value that is not an Error to onError (wrapped, the value as `cause`)
  it("answers a thrown string or object with the same generic error", async () => {
    for (const thrown of ["secret detail", { secret: "detail" }]) {
      const response = await appThatThrows(thrown).request("/boom");
      expect(response.status).toBe(500);
      expect(await jsonOf(response)).toEqual({ error: "internal" });
    }
  });

  it("is installed on the real app", async () => {
    const test = createTestContext();
    try {
      const app = createApp(test.ctx);
      expect(await (await app.request("/api/v1/nothing")).json()).toEqual({ error: "not_found" });
      expect(await (await app.request("/api/v1/live")).json()).toMatchObject({ error: "unauthorized" });
    } finally {
      test.cleanup();
    }
  });
});
