import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOGS_PAGE_SIZE, LOGS_REFRESH_MS, useAdminLogs } from "./useAdminLogs";

const mocks = vi.hoisted(() => ({ listLogs: vi.fn(), downloadLogs: vi.fn() }));

vi.mock("../../../api/logs", () => ({ listLogs: mocks.listLogs, downloadLogs: mocks.downloadLogs }));

describe("useAdminLogs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listLogs.mockImplementation(({ page }: { page: number }) => Promise.resolve({ items: [], total: 120, page, pageSize: LOGS_PAGE_SIZE }));
    mocks.downloadLogs.mockResolvedValue(undefined);
  });
  afterEach(() => vi.useRealTimers());

  it("loads the first page of the last 24 hours and counts the pages", async () => {
    const { result } = renderHook(() => useAdminLogs());
    await waitFor(() => expect(result.current.data).toBeDefined());
    const query = mocks.listLogs.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(query).toMatchObject({ page: 1, pageSize: LOGS_PAGE_SIZE });
    expect(Date.now() - new Date(query.from as string).getTime()).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000 - 1000);
    expect(result.current.pages).toBe(3);
  });

  it("filters, goes back to the first page and searches after the typing pauses", async () => {
    const { result } = renderHook(() => useAdminLogs());
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.setPage(2));
    act(() => result.current.update({ minLevel: "warn", area: "auth", range: "all", search: " lockout " }));
    expect(result.current.page).toBe(1);
    await waitFor(() => expect(mocks.listLogs).toHaveBeenLastCalledWith({ minLevel: "warn", area: "auth", q: "lockout", page: 1, pageSize: LOGS_PAGE_SIZE }));
  });

  it("reloads every few seconds while auto-refresh is on", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = renderHook(() => useAdminLogs());
    await waitFor(() => expect(result.current.data).toBeDefined());
    const before = mocks.listLogs.mock.calls.length;

    act(() => result.current.setAutoRefresh(true));
    await act(() => vi.advanceTimersByTimeAsync(LOGS_REFRESH_MS));
    await waitFor(() => expect(mocks.listLogs.mock.calls.length).toBe(before + 1));
    expect(result.current.data).toBeDefined();

    act(() => result.current.setAutoRefresh(false));
    await act(() => vi.advanceTimersByTimeAsync(LOGS_REFRESH_MS * 2));
    expect(mocks.listLogs.mock.calls.length).toBe(before + 1);
  });

  it("downloads what the filters select", async () => {
    const { result } = renderHook(() => useAdminLogs());
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.update({ minLevel: "error", range: "all" }));
    await act(() => result.current.download("text"));
    expect(mocks.downloadLogs).toHaveBeenCalledWith({ minLevel: "error" }, "text");
  });
});
