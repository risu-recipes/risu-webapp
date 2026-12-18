import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAdminUsers } from "./useAdminUsers";

const mocks = vi.hoisted(() => ({ listUsers: vi.fn() }));

vi.mock("../../../api/admin", () => ({ listUsers: mocks.listUsers }));

describe("useAdminUsers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listUsers.mockResolvedValue({ items: [], total: 60, page: 1, pageSize: 25 });
  });
  afterEach(() => vi.useRealTimers());

  it("loads the first page and counts the pages", async () => {
    const { result } = renderHook(() => useAdminUsers());
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(mocks.listUsers).toHaveBeenCalledWith({ q: undefined, page: 1, pageSize: 25 });
    expect(result.current.pages).toBe(3);
  });

  it("loads another page", async () => {
    const { result } = renderHook(() => useAdminUsers());
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.setPage(2));
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: undefined, page: 2, pageSize: 25 }));
  });

  it("searches after the typing pauses and starts at the first page", async () => {
    const { result } = renderHook(() => useAdminUsers());
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.setPage(2));
    act(() => result.current.setSearch(" mia "));
    expect(result.current.page).toBe(1);
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: "mia", page: 1, pageSize: 25 }));
  });

  it("moves back to the last page when a reload finds fewer pages", async () => {
    let total = 60;
    mocks.listUsers.mockImplementation(({ page }: { page: number }) => Promise.resolve({ items: [], total, page, pageSize: 25 }));
    const { result } = renderHook(() => useAdminUsers());
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.setPage(3));
    await waitFor(() => expect(result.current.data?.page).toBe(3));

    total = 50;
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.page).toBe(2));
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: undefined, page: 2, pageSize: 25 }));
    expect(result.current.pages).toBe(2);
  });
});
