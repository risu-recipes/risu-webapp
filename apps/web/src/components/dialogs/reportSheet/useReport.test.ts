import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { useReport } from "./useReport";

const mocks = vi.hoisted(() => ({ createReport: vi.fn(), reportCommunityRecipe: vi.fn(), toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("@/api/communities", () => ({ reportCommunityRecipe: mocks.reportCommunityRecipe }));
vi.mock("@/api/reports", () => ({ createReport: mocks.createReport }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

describe("useReport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.createReport.mockResolvedValue({ id: "x", createdAt: "" });
  });

  it("reports the recipe with the reason and a trimmed note", async () => {
    const { result } = renderHook(() => useReport("r1"));
    let sent = false;
    await act(async () => {
      sent = await result.current.send("spam", "  buy now ");
    });
    expect(sent).toBe(true);
    expect(mocks.createReport).toHaveBeenCalledWith({ targetType: "recipe", targetId: "r1", reason: "spam", note: "buy now" });
    expect(mocks.toast.success).toHaveBeenCalledWith("Report sent. Thank you.");
  });

  it("sends a report about a recipe of another server there", async () => {
    mocks.reportCommunityRecipe.mockResolvedValue(undefined);
    const { result } = renderHook(() => useReport("m1", "recipe", "mias-key"));
    await act(async () => void (await result.current.send("copyright", " ")));
    expect(mocks.reportCommunityRecipe).toHaveBeenCalledWith("mias-key", "m1", { reason: "copyright", note: undefined });
    expect(mocks.createReport).not.toHaveBeenCalled();
  });

  it("reports a collection when told so", async () => {
    const { result } = renderHook(() => useReport("c1", "collection"));
    await act(() => result.current.send("spam", ""));
    expect(mocks.createReport).toHaveBeenCalledWith(expect.objectContaining({ targetType: "collection", targetId: "c1" }));
  });

  it("reports a person and tells when their profile was reported before", async () => {
    mocks.createReport.mockRejectedValue(new ApiRequestError(409, "conflict", "x"));
    const { result } = renderHook(() => useReport("u1", "user"));
    await act(() => result.current.send("offensive", ""));
    expect(mocks.createReport).toHaveBeenCalledWith(expect.objectContaining({ targetType: "user", targetId: "u1" }));
    expect(mocks.toast.danger).toHaveBeenCalledWith("You already reported this profile.");
  });

  it("leaves out an empty note", async () => {
    const { result } = renderHook(() => useReport("r1"));
    await act(() => result.current.send("other", "   "));
    expect(mocks.createReport).toHaveBeenCalledWith(expect.objectContaining({ note: undefined }));
  });

  it("tells when the recipe was reported before", async () => {
    mocks.createReport.mockRejectedValue(new ApiRequestError(409, "conflict", "x"));
    const { result } = renderHook(() => useReport("r1"));
    let sent = true;
    await act(async () => {
      sent = await result.current.send("spam", "");
    });
    expect(sent).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalledWith("You already reported this recipe.");
  });

  it("tells when too many reports were sent", async () => {
    mocks.createReport.mockRejectedValue(new ApiRequestError(429, "rate_limited", "x"));
    const { result } = renderHook(() => useReport("r1"));
    await act(() => result.current.send("spam", ""));
    expect(mocks.toast.danger).toHaveBeenCalledWith("Too many attempts. Try again later.");
  });
});
