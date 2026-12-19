import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../../app";
import { jsonOf, testOrigin } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { isJsonLikeBody } from "./jsonBodyLimit";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

const twoMegabytes = JSON.stringify({ email: "admin@example.com", password: "x".repeat(2 * 1024 * 1024) });

function postSetup(body: string, contentType?: string) {
  const headers: Record<string, string> = { origin: testOrigin };
  if (contentType) {
    headers["content-type"] = contentType;
  }
  return createApp(test.ctx).request("/api/v1/setup", { method: "POST", headers, body });
}

describe("isJsonLikeBody", () => {
  it("counts JSON, text and untyped bodies, and leaves file uploads out", () => {
    expect(isJsonLikeBody("application/json; charset=utf-8")).toBe(true);
    expect(isJsonLikeBody("application/merge-patch+json")).toBe(true);
    expect(isJsonLikeBody("text/plain")).toBe(true);
    expect(isJsonLikeBody(undefined)).toBe(true);
    expect(isJsonLikeBody("image/jpeg")).toBe(false);
    expect(isJsonLikeBody("multipart/form-data; boundary=x")).toBe(false);
    expect(isJsonLikeBody("application/octet-stream")).toBe(false);
  });
});

describe("JSON body limit on /api/v1", () => {
  it("refuses a JSON body over 1 MB with 413 on any route", async () => {
    const response = await postSetup(twoMegabytes, "application/json");
    expect(response.status).toBe(413);
    expect(await jsonOf(response)).toMatchObject({ error: "payload_too_large" });
  });

  it("also refuses a large body sent as text or without a content type, which the JSON parser would read too", async () => {
    expect((await postSetup(twoMegabytes, "text/plain")).status).toBe(413);
    expect((await postSetup(twoMegabytes)).status).toBe(413);
  });

  it("leaves file uploads to their own limit", async () => {
    const response = await postSetup(twoMegabytes, "image/png");
    expect(response.status).not.toBe(413);
  });

  it("does not read a body of another content type as JSON, so a large one cannot get past the limit", async () => {
    const response = await postSetup(JSON.stringify({ email: "admin@example.com", password: "correct horse battery" }), "application/x-anything");
    expect(response.status).toBe(400);
  });

  it("lets normal JSON bodies through", async () => {
    const response = await postSetup(JSON.stringify({ email: "admin@example.com", password: "correct horse battery" }), "application/json");
    expect(response.status).toBe(201);
  });
});

describe("body limit on /api/auth", () => {
  const signIn = (body: string, contentType = "application/json") =>
    createApp(test.ctx).request("/api/auth/sign-in/email", { method: "POST", headers: { "origin": testOrigin, "content-type": contentType }, body });

  it("refuses a body over 64 KB with 413, whatever its content type", async () => {
    const large = JSON.stringify({ email: "admin@example.com", password: "x".repeat(100 * 1024) });
    const response = await signIn(large);
    expect(response.status).toBe(413);
    expect(await jsonOf(response)).toMatchObject({ error: "payload_too_large", message: "The request body is larger than 64 KB" });
    expect((await signIn(large, "application/x-anything")).status).toBe(413);
  });

  it("lets a normal sign-in through", async () => {
    expect((await signIn(JSON.stringify({ email: "nobody@example.com", password: "correct horse battery" }))).status).toBe(401);
  });
});
