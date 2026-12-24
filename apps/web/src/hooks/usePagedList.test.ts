import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api/client";
import { usePagedList } from "./usePagedList";

const mocks = vi.hoisted(() => ({ toast: { danger: vi.fn() } }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const pageOf = (ids: string[], page: number, total: number) => ({ items: ids.map((id) => ({ id })), total, page, pageSize: 2 });
const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe("usePagedList", () => {
  const loadPage = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("loads the first page, then appends the next one", async () => {
    loadPage.mockImplementation(async (page: number) => (page === 1 ? pageOf(["a", "b"], 1, 3) : pageOf(["c"], 2, 3)));
    const { result } = renderHook(() => usePagedList("q", loadPage));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(ids(result.current.items)).toEqual(["a", "b"]);
    expect(result.current.hasMore).toBe(true);

    await act(() => result.current.loadMore());
    expect(ids(result.current.items)).toEqual(["a", "b", "c"]);
    expect(result.current.hasMore).toBe(false);
    expect(loadPage).toHaveBeenLastCalledWith(2, expect.anything());
  });

  it("says when the next page fails and keeps what was loaded", async () => {
    loadPage.mockImplementation(async (page: number) => {
      if (page === 1) return pageOf(["a", "b"], 1, 3);
      throw new ApiRequestError(500, "internal", "down");
    });
    const { result } = renderHook(() => usePagedList("q", loadPage));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(() => result.current.loadMore());
    expect(mocks.toast.danger).toHaveBeenCalledWith("More could not be loaded. Please try again.");
    expect(ids(result.current.items)).toEqual(["a", "b"]);
    expect(result.current.hasMore).toBe(true);
    expect(result.current.isLoadingMore).toBe(false);
  });

  it("hands out why the first page failed", async () => {
    const failure = new ApiRequestError(500, "internal", "down");
    loadPage.mockRejectedValue(failure);
    const { result } = renderHook(() => usePagedList("q", loadPage));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(failure);
  });

  it("starts over when the key changes", async () => {
    loadPage.mockImplementation(async () => pageOf(["x"], 1, 1));
    const { result, rerender } = renderHook(({ key }) => usePagedList(key, loadPage), { initialProps: { key: "one" } });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    loadPage.mockImplementation(async () => pageOf(["y"], 1, 1));
    rerender({ key: "two" });
    expect(result.current.isLoading).toBe(true);
    expect(ids(result.current.items)).toEqual([]);
    await waitFor(() => expect(ids(result.current.items)).toEqual(["y"]));
  });

  it("drops items a later page repeats and still stops after the last page", async () => {
    loadPage.mockImplementation(async (page: number) => (page === 1 ? pageOf(["a", "b"], 1, 4) : pageOf(["b", "c"], 2, 4)));
    const { result } = renderHook(() => usePagedList("q", loadPage));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(() => result.current.loadMore());
    expect(ids(result.current.items)).toEqual(["a", "b", "c"]);
    expect(result.current.hasMore).toBe(false);
  });

  it("does not carry a pending load more over to a new key", async () => {
    let finish: (value: unknown) => void = () => {};
    loadPage.mockImplementation((page: number) => (page === 1 ? Promise.resolve(pageOf(["a", "b"], 1, 3)) : new Promise((resolve) => (finish = resolve))));
    const { result, rerender } = renderHook(({ key }) => usePagedList(key, loadPage), { initialProps: { key: "one" } });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => void result.current.loadMore());
    expect(result.current.isLoadingMore).toBe(true);
    rerender({ key: "two" });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isLoadingMore).toBe(false);
    await act(async () => finish(pageOf(["c"], 2, 3)));
    expect(ids(result.current.items)).toEqual(["a", "b"]);
  });

  it("reports a failure and tries again", async () => {
    loadPage.mockRejectedValueOnce(new ApiRequestError(500, "internal", "down")).mockResolvedValue(pageOf(["a"], 1, 1));
    const { result } = renderHook(() => usePagedList("q", loadPage));
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => result.current.retry());
    await waitFor(() => expect(ids(result.current.items)).toEqual(["a"]));
    expect(result.current.isError).toBe(false);
  });
});
