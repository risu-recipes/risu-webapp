import type { FC, PropsWithChildren } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAdminUsers } from "./useAdminUsers";

const mocks = vi.hoisted(() => ({ listUsers: vi.fn() }));

vi.mock("../../../api/admin", () => ({ listUsers: mocks.listUsers }));

let where = "";
const Track: FC = () => {
  const { pathname, search } = useLocation();
  where = pathname + search;
  return null;
};
const inRouter = (url: string) => ({ children }: PropsWithChildren) => createElement(MemoryRouter, { initialEntries: [url] }, children, createElement(Track));

describe("useAdminUsers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listUsers.mockResolvedValue({ items: [], total: 60, page: 1, pageSize: 25 });
  });
  afterEach(() => vi.useRealTimers());

  it("loads the first page and counts the pages", async () => {
    const { result } = renderHook(() => useAdminUsers(), { wrapper: inRouter("/admin/users") });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(mocks.listUsers).toHaveBeenCalledWith({ q: undefined, page: 1, pageSize: 25 });
    expect(result.current.pages).toBe(3);
  });

  it("loads another page", async () => {
    const { result } = renderHook(() => useAdminUsers(), { wrapper: inRouter("/admin/users") });
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.setPage(2));
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: undefined, page: 2, pageSize: 25 }));
  });

  it("searches after the typing pauses and starts at the first page", async () => {
    const { result } = renderHook(() => useAdminUsers(), { wrapper: inRouter("/admin/users") });
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.setPage(2));
    act(() => result.current.setSearch(" mia "));
    expect(result.current.page).toBe(1);
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: "mia", page: 1, pageSize: 25 }));
  });

  it("keeps the search and the page in the URL, replacing it while typing", async () => {
    const { result } = renderHook(() => useAdminUsers(), { wrapper: inRouter("/admin/users") });
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.setSearch("mia"));
    expect(where).toBe("/admin/users?q=mia");
    expect(result.current.search).toBe("mia");
    act(() => result.current.setPage(2));
    expect(where).toBe("/admin/users?q=mia&page=2");
    act(() => result.current.setSearch(""));
    expect(where).toBe("/admin/users");
  });

  it("starts from the search and page in the URL", async () => {
    const { result } = renderHook(() => useAdminUsers(), { wrapper: inRouter("/admin/users?q=mia&page=2") });
    expect(result.current.search).toBe("mia");
    expect(result.current.page).toBe(2);
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: "mia", page: 2, pageSize: 25 }));
  });

  it("moves back to the last page when the page is past the end", async () => {
    mocks.listUsers.mockImplementation(({ page }: { page: number }) => Promise.resolve({ items: [], total: 50, page, pageSize: 25 }));
    const { result } = renderHook(() => useAdminUsers(), { wrapper: inRouter("/admin/users?page=9") });
    await waitFor(() => expect(result.current.page).toBe(2));
    expect(where).toBe("/admin/users?page=2");
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: undefined, page: 2, pageSize: 25 }));
  });

  it("reads the filter from the URL and ignores an unknown one", async () => {
    const { result } = renderHook(() => useAdminUsers(), { wrapper: inRouter("/admin/users?filter=suspended") });
    expect(result.current.filter).toBe("suspended");
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: undefined, filter: "suspended", page: 1, pageSize: 25 }));
    const other = renderHook(() => useAdminUsers(), { wrapper: inRouter("/admin/users?filter=bogus") });
    expect(other.result.current.filter).toBeUndefined();
  });

  it("changes the filter in the URL, starts at the first page and keeps the search", async () => {
    const { result } = renderHook(() => useAdminUsers(), { wrapper: inRouter("/admin/users?q=mia&page=2") });
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.setFilter("admins"));
    expect(where).toBe("/admin/users?q=mia&filter=admins");
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: "mia", filter: "admins", page: 1, pageSize: 25 }));
    act(() => result.current.setPage(2));
    expect(where).toBe("/admin/users?q=mia&filter=admins&page=2");
    act(() => result.current.setSearch("leo"));
    expect(where).toBe("/admin/users?q=leo&filter=admins");
    act(() => result.current.setFilter(undefined));
    expect(where).toBe("/admin/users?q=leo");
  });
});
