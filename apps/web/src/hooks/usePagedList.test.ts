import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api/client";
import { usePagedList } from "./usePagedList";

const mocks = vi.hoisted(() => ({ toast: { danger: vi.fn() } }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const pageOf = (ids: string[], page: number, total: number) => ({ items: ids.map((id) => ({ id })), total, page, pageSize: 2 });
const ids = (items: { id: string }[]) => items.map((item) => item.id);
const sizes = { pageSize: 2, maxPageSize: 10 };

/** The page as the history entry `entry`: a new one for a page just opened, the same again for coming back to it */
const onEntry = (entry: string) => ({
  wrapper: ({ children }: { children: ReactNode }) => createElement(MemoryRouter, { initialEntries: [{ pathname: "/list", key: entry }] }, children),
});
const renderList = (loadPage: Parameters<typeof usePagedList>[2], key = "q", entry = "entry-1", pageSizes = sizes) =>
  renderHook(({ query }) => usePagedList(query, pageSizes, loadPage), { initialProps: { query: key }, ...onEntry(entry) });

describe("usePagedList", () => {
  const loadPage = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("loads the first page, then appends the next one", async () => {
    loadPage.mockImplementation(async (page: number) => (page === 1 ? pageOf(["a", "b"], 1, 3) : pageOf(["c"], 2, 3)));
    const { result } = renderList(loadPage);
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(ids(result.current.items)).toEqual(["a", "b"]);
    expect(result.current.hasMore).toBe(true);

    await act(() => result.current.loadMore());
    expect(ids(result.current.items)).toEqual(["a", "b", "c"]);
    expect(result.current.hasMore).toBe(false);
    expect(loadPage).toHaveBeenLastCalledWith(2, 2, expect.anything());
  });

  it("says when the next page fails and keeps what was loaded", async () => {
    loadPage.mockImplementation(async (page: number) => {
      if (page === 1) return pageOf(["a", "b"], 1, 3);
      throw new ApiRequestError(500, "internal", "down");
    });
    const { result } = renderList(loadPage);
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
    const { result } = renderList(loadPage);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(failure);
  });

  it("starts over when the key changes", async () => {
    loadPage.mockImplementation(async () => pageOf(["x"], 1, 1));
    const { result, rerender } = renderList(loadPage, "one");
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    loadPage.mockImplementation(async () => pageOf(["y"], 1, 1));
    rerender({ query: "two" });
    expect(result.current.isLoading).toBe(true);
    expect(ids(result.current.items)).toEqual([]);
    await waitFor(() => expect(ids(result.current.items)).toEqual(["y"]));
  });

  it("drops items a later page repeats and still stops after the last page", async () => {
    loadPage.mockImplementation(async (page: number) => (page === 1 ? pageOf(["a", "b"], 1, 4) : pageOf(["b", "c"], 2, 4)));
    const { result } = renderList(loadPage);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(() => result.current.loadMore());
    expect(ids(result.current.items)).toEqual(["a", "b", "c"]);
    expect(result.current.hasMore).toBe(false);
  });

  it("does not carry a pending load more over to a new key", async () => {
    let finish: (value: unknown) => void = () => {};
    loadPage.mockImplementation((page: number) => (page === 1 ? Promise.resolve(pageOf(["a", "b"], 1, 3)) : new Promise((resolve) => (finish = resolve))));
    const { result, rerender } = renderList(loadPage, "one");
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => void result.current.loadMore());
    expect(result.current.isLoadingMore).toBe(true);
    rerender({ query: "two" });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isLoadingMore).toBe(false);
    await act(async () => finish(pageOf(["c"], 2, 3)));
    expect(ids(result.current.items)).toEqual(["a", "b"]);
  });

  it("reports a failure and tries again", async () => {
    loadPage.mockRejectedValueOnce(new ApiRequestError(500, "internal", "down")).mockResolvedValue(pageOf(["a"], 1, 1));
    const { result } = renderList(loadPage);
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => result.current.retry());
    await waitFor(() => expect(ids(result.current.items)).toEqual(["a"]));
    expect(result.current.isError).toBe(false);
  });

  describe("coming back to the page", () => {
    const letters = ["a", "b", "c", "d", "e", "f", "g"];
    /** Seven items, read like the server does */
    const serve = async (page: number, pageSize: number) => ({ items: letters.slice((page - 1) * pageSize, page * pageSize).map((id) => ({ id })), total: letters.length, page, pageSize });

    /** Opens the list on a history entry and taps "show more" twice */
    const readThreePages = async (entry: string, pageSizes = sizes) => {
      const first = renderList(loadPage, "q", entry, pageSizes);
      await waitFor(() => expect(first.result.current.isLoading).toBe(false));
      await act(() => first.result.current.loadMore());
      await act(() => first.result.current.loadMore());
      expect(ids(first.result.current.items)).toEqual(letters.slice(0, 6));
      first.unmount();
      loadPage.mockClear();
    };

    it("loads as many pages as were shown, in one request, and goes on with the page after them", async () => {
      loadPage.mockImplementation(serve);
      await readThreePages("entry-1");
      const { result } = renderList(loadPage);
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(loadPage).toHaveBeenCalledExactlyOnceWith(1, 6, expect.anything());
      expect(ids(result.current.items)).toEqual(letters.slice(0, 6));
      expect(result.current.hasMore).toBe(true);

      await act(() => result.current.loadMore());
      expect(loadPage).toHaveBeenLastCalledWith(4, 2, expect.anything());
      expect(ids(result.current.items)).toEqual(letters);
      expect(result.current.hasMore).toBe(false);
    });

    it("asks for no more at once than the route gives, and reads the rest page by page", async () => {
      loadPage.mockImplementation(serve);
      await readThreePages("entry-1", { pageSize: 2, maxPageSize: 5 });
      const { result } = renderList(loadPage, "q", "entry-1", { pageSize: 2, maxPageSize: 5 });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(loadPage.mock.calls.map(([page, pageSize]) => [page, pageSize])).toEqual([[1, 4], [3, 2]]);
      expect(ids(result.current.items)).toEqual(letters.slice(0, 6));
      expect(result.current.hasMore).toBe(true);
    });

    it("starts with the first page on a page opened anew, and for another query", async () => {
      loadPage.mockImplementation(serve);
      await readThreePages("entry-1");
      const opened = renderList(loadPage, "q", "entry-2");
      await waitFor(() => expect(opened.result.current.isLoading).toBe(false));
      expect(loadPage).toHaveBeenCalledExactlyOnceWith(1, 2, expect.anything());
      opened.unmount();
      loadPage.mockClear();

      const { result } = renderList(loadPage, "other");
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(loadPage).toHaveBeenCalledExactlyOnceWith(1, 2, expect.anything());
      expect(ids(result.current.items)).toEqual(["a", "b"]);
    });

    it("stops at the end of a list that got shorter meanwhile", async () => {
      loadPage.mockImplementation(serve);
      await readThreePages("entry-1");
      loadPage.mockImplementation(async (page: number, pageSize: number) => ({ ...pageOf(["a", "b", "c"], page, 3), pageSize }));
      const { result } = renderList(loadPage);
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(ids(result.current.items)).toEqual(["a", "b", "c"]);
      expect(result.current.hasMore).toBe(false);
    });
  });
});
