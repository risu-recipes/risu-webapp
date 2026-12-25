import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onSessionRejected } from "./client";
import { downloadFile } from "./download";

describe("downloadFile", () => {
  let followed: { href: string; name: string }[];

  beforeEach(() => {
    followed = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      followed.push({ href: this.getAttribute("href") ?? "", name: this.download });
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const download = () => downloadFile("/me/export?x=1", "export.zip", "/me/export/check");

  it("asks whether the download would start and then leaves the file to the browser, without fetching it", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    await download();
    expect(fetchMock.mock.calls.map(([url]) => url as string)).toEqual(["/api/v1/me/export/check"]);
    expect(followed).toEqual([{ href: "/api/v1/me/export?x=1", name: "export.zip" }]);
  });

  it("rejects with the error of the server and follows no link", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "rate_limited" }), { status: 429, headers: { "Retry-After": "120" } })));
    await expect(download()).rejects.toMatchObject({ status: 429, code: "rate_limited", retryAfter: 120 });
    expect(followed).toEqual([]);
  });

  it("reports a refused download, so an ended session is noticed", async () => {
    const rejected = vi.fn();
    const unsubscribe = onSessionRejected(rejected);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 })));
    await expect(download()).rejects.toMatchObject({ status: 401 });
    expect(rejected).toHaveBeenCalledTimes(1);
    expect(followed).toEqual([]);
    unsubscribe();
  });

  it("rejects when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(download()).rejects.toMatchObject({ status: 0, code: "network" });
    expect(followed).toEqual([]);
  });
});
