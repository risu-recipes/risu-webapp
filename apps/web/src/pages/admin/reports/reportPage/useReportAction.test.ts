import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { useReportAction } from "./useReportAction";

const mocks = vi.hoisted(() => ({ actOnReport: vi.fn(), success: vi.fn(), danger: vi.fn() }));
vi.mock("../../../../api/adminReports", () => ({ actOnReport: mocks.actOnReport }));
vi.mock("@heroui/react", () => ({ toast: { success: mocks.success, danger: mocks.danger } }));

describe("useReportAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("sends the trimmed note and reports back", async () => {
    mocks.actOnReport.mockResolvedValue({});
    const onDone = vi.fn();
    const { result } = renderHook(() => useReportAction("r1", onDone, vi.fn()));
    await act(() => result.current.act("make-private", "  Copied  "));
    expect(mocks.actOnReport).toHaveBeenCalledWith("r1", "make-private", "Copied");
    expect(mocks.success).toHaveBeenCalledWith("Made private");
    expect(onDone).toHaveBeenCalled();
  });

  it("sends no note when it is empty", async () => {
    mocks.actOnReport.mockResolvedValue({});
    const { result } = renderHook(() => useReportAction("r1", vi.fn(), vi.fn()));
    await act(() => result.current.act("dismiss", " "));
    expect(mocks.actOnReport).toHaveBeenCalledWith("r1", "dismiss", undefined);
  });

  it("keeps the sheet open on a failure and asks for a reload", async () => {
    mocks.actOnReport.mockRejectedValue(new ApiRequestError(409, "conflict", "x"));
    const onDone = vi.fn();
    const onFailed = vi.fn();
    const { result } = renderHook(() => useReportAction("r1", onDone, onFailed));
    await act(() => result.current.act("make-private", ""));
    expect(mocks.danger).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(onFailed).toHaveBeenCalled();
  });
});
