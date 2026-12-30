import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, isApiRequestError, onSessionRejected, readLimitMs, request, toRequestError } from "./client";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("toRequestError", () => {
  it("reads the format of our API", () => {
    const error = toRequestError(422, { error: "validation_failed", message: "Invalid", issues: [{ path: ["title"], message: "Required" }] });
    expect(error).toMatchObject({ status: 422, code: "validation_failed", message: "Invalid" });
    expect(error.issues).toEqual([{ path: ["title"], message: "Required" }]);
  });

  it("reads the format of Better Auth", () => {
    const error = toRequestError(401, { message: "Invalid email or password", code: "INVALID_EMAIL_OR_PASSWORD" });
    expect(error).toMatchObject({ status: 401, code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" });
    expect(error.issues).toBeUndefined();
  });

  it("reads the wait of a 429 from Retry-After, or from Better Auth's body", () => {
    expect(toRequestError(429, { error: "rate_limited" }, undefined, new Headers({ "Retry-After": "120" })).retryAfter).toBe(120);
    expect(toRequestError(429, { message: "Too many", code: "PASSWORD_LOCKED", retryAfter: 600 }).retryAfter).toBe(600);
    expect(toRequestError(429, { error: "rate_limited" }, undefined, new Headers({ "Retry-After": "Wed, 21 Oct 2015 07:28:00 GMT" })).retryAfter).toBeUndefined();
    expect(toRequestError(429, { error: "rate_limited" }).retryAfter).toBeUndefined();
  });

  it("has no code for a plain message", () => {
    expect(toRequestError(403, { message: "Forbidden" })).toMatchObject({ status: 403, code: undefined, message: "Forbidden" });
  });

  it("falls back to a message with the status when the body says nothing", () => {
    expect(toRequestError(502, undefined)).toMatchObject({ status: 502, code: undefined, message: "Request failed (502)" });
    expect(toRequestError(500, "oops", "Custom").message).toBe("Custom");
  });
});

describe("isApiRequestError", () => {
  it("recognises the class only", () => {
    expect(isApiRequestError(new ApiRequestError(400, undefined, "x"))).toBe(true);
    expect(isApiRequestError(new Error("x"))).toBe(false);
  });
});

describe("request", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls /api/v1 with the session cookie and returns the parsed JSON", async () => {
    fetchMock.mockResolvedValue(json({ ok: 1 }));
    expect(await request("/recipes")).toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/recipes", expect.objectContaining({ method: "GET", credentials: "include" }));
  });

  it("puts the query in the URL and leaves out undefined values", async () => {
    fetchMock.mockResolvedValue(json({}));
    await request("/recipes", { query: { scope: "public", page: 2, category: undefined, flag: false } });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/recipes?scope=public&page=2&flag=false");
  });

  it("sends a body as JSON", async () => {
    fetchMock.mockResolvedValue(json({}, 201));
    await request("/recipes", { method: "POST", body: { title: "Soup" } });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.body).toBe("{\"title\":\"Soup\"}");
    expect(init.headers).toMatchObject({ "Content-Type": "application/json" });
  });

  it("sends a form as it is and leaves its content type to the browser", async () => {
    fetchMock.mockResolvedValue(json({}));
    const form = new FormData();
    await request("/ai/import", { method: "POST", body: form });
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.body).toBe(form);
    expect(init.headers).toEqual({});
  });

  it("sends a blob as it is, with its own type", async () => {
    fetchMock.mockResolvedValue(json({}));
    const blob = new Blob(["x"], { type: "image/webp" });
    await request("/recipes/r1/cover", { method: "PUT", body: blob });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.body).toBe(blob);
    expect(init.headers).toMatchObject({ "Content-Type": "image/webp" });
  });

  it("passes extra headers on", async () => {
    fetchMock.mockResolvedValue(json({}));
    await request("/x", { headers: { "x-invite-token": "t" } });
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toMatchObject({ "x-invite-token": "t" });
  });

  it("resolves with undefined for an empty answer", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    expect(await request("/recipes/r1", { method: "DELETE" })).toBeUndefined();
  });

  it("rejects with the error of our API", async () => {
    fetchMock.mockResolvedValue(json({ error: "not_found", message: "No such recipe" }, 404));
    await expect(request("/recipes/x")).rejects.toMatchObject({ name: "ApiRequestError", status: 404, code: "not_found", message: "No such recipe" });
  });

  it("reports a refused request (401, 403) so the session is checked, but not other failures", async () => {
    const rejected = vi.fn();
    const unsubscribe = onSessionRejected(rejected);
    for (const status of [401, 403, 404, 500]) {
      fetchMock.mockResolvedValueOnce(json({ error: "x", message: "x" }, status));
      await expect(request("/recipes")).rejects.toMatchObject({ status });
    }
    expect(rejected).toHaveBeenCalledTimes(2);
    unsubscribe();
    fetchMock.mockResolvedValueOnce(json({ error: "x", message: "x" }, 401));
    await expect(request("/recipes")).rejects.toMatchObject({ status: 401 });
    expect(rejected).toHaveBeenCalledTimes(2);
  });

  it("rejects a 429 with the wait from Retry-After", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "rate_limited" }), { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "300" } }));
    await expect(request("/me/avatar", { method: "PUT" })).rejects.toMatchObject({ status: 429, code: "rate_limited", retryAfter: 300 });
  });

  it("rejects with the error of Better Auth", async () => {
    fetchMock.mockResolvedValue(json({ message: "Too short", code: "PASSWORD_TOO_SHORT" }, 400));
    await expect(request("/x")).rejects.toMatchObject({ status: 400, code: "PASSWORD_TOO_SHORT" });
  });

  it("rejects with status 0 and code network when the server is down", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(request("/x")).rejects.toMatchObject({ status: 0, code: "network" });
  });

  it("rethrows an abort as it is", async () => {
    const abort = new DOMException("aborted", "AbortError");
    fetchMock.mockRejectedValue(abort);
    await expect(request("/x")).rejects.toBe(abort);
  });

  it("rejects when the connection breaks while the answer is read", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, headers: new Headers(), text: () => Promise.reject(new TypeError("network error")) });
    await expect(request("/x")).rejects.toMatchObject({ status: 0, code: "network" });
  });

  describe("without an answer", () => {
    const silentFetch = (_url: string, { signal }: RequestInit) =>
      new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason)));

    beforeEach(() => {
      vi.useFakeTimers();
      fetchMock.mockImplementation(silentFetch);
    });
    afterEach(() => vi.useRealTimers());

    it("gives up a read after the limit", async () => {
      const failed = vi.fn();
      request("/x").catch(failed);
      await vi.advanceTimersByTimeAsync(readLimitMs - 1);
      expect(failed).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(failed).toHaveBeenCalledWith(expect.objectContaining({ status: 0, code: "network" }));
    });

    it("leaves the time to a write, which may have been saved", async () => {
      const failed = vi.fn();
      request("/x", { method: "PUT", body: {} }).catch(failed);
      await vi.advanceTimersByTimeAsync(readLimitMs * 2);
      expect(failed).not.toHaveBeenCalled();
    });

    it("still ends a read when the caller gives up", async () => {
      const controller = new AbortController();
      const failed = vi.fn();
      request("/x", { signal: controller.signal }).catch(failed);
      controller.abort();
      await vi.advanceTimersByTimeAsync(0);
      expect(failed).toHaveBeenCalledWith(expect.objectContaining({ name: "AbortError" }));
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  it("copes with an error page that is no JSON", async () => {
    fetchMock.mockResolvedValue(new Response("<html>Bad gateway</html>", { status: 502 }));
    await expect(request("/x")).rejects.toMatchObject({ status: 502, code: undefined });
  });
});
