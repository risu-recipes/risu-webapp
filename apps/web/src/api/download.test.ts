import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onSessionRejected } from "./client";
import { downloadFile } from "./download";

describe("downloadFile", () => {
  let saved: string[];

  beforeEach(() => {
    saved = [];
    URL.createObjectURL = vi.fn(() => "blob:file");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("saves the file under the name of the server and frees it later", async () => {
    vi.useFakeTimers();
    const response = new Response("{}", { headers: { "Content-Disposition": "attachment; filename=\"recipes-export-2026-12-16.json\"" } });
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchMock);
    await downloadFile("/me/export", "export.json");
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/me/export", { credentials: "include" });
    expect(saved).toEqual(["recipes-export-2026-12-16.json"]);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:file");
  });

  it("rejects with the error of the server", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "rate_limited" }), { status: 429 })));
    await expect(downloadFile("/me/export", "export.json")).rejects.toMatchObject({ status: 429, code: "rate_limited" });
    expect(saved).toEqual([]);
  });

  it("reports a refused download, so an ended session is noticed", async () => {
    const rejected = vi.fn();
    const unsubscribe = onSessionRejected(rejected);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 })));
    await expect(downloadFile("/me/export", "export.json")).rejects.toMatchObject({ status: 401 });
    expect(rejected).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it("rejects when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(downloadFile("/me/export", "export.json")).rejects.toMatchObject({ status: 0, code: "network" });
  });
});
