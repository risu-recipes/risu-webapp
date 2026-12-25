import { beforeEach, describe, expect, it, vi } from "vitest";
import { downloadLogs } from "./logs";

const mocks = vi.hoisted(() => ({ request: vi.fn(), saveUrl: vi.fn() }));

vi.mock("./client", async (importOriginal) => ({ ...(await importOriginal<typeof import("./client")>()), request: mocks.request }));
vi.mock("../utils/download/saveUrl", () => ({ saveUrl: mocks.saveUrl }));

describe("downloadLogs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("leaves the file to the browser as a link with the filters, once the server says the download would start", async () => {
    mocks.request.mockResolvedValue(undefined);
    await downloadLogs({ minLevel: "error", q: "disk full", area: undefined }, "text");
    expect(mocks.request).toHaveBeenCalledWith("/admin/logs/download/check");
    expect(mocks.saveUrl).toHaveBeenCalledWith("/api/v1/admin/logs/download?format=text&minLevel=error&q=disk+full", "logs.log");
  });

  it("follows no link when the download would be refused", async () => {
    mocks.request.mockRejectedValue(new Error("offline"));
    await expect(downloadLogs({}, "ndjson")).rejects.toThrow("offline");
    expect(mocks.saveUrl).not.toHaveBeenCalled();
  });
});
