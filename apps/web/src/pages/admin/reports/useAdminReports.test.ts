import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAdminReports } from "./useAdminReports";

const mocks = vi.hoisted(() => ({ listReports: vi.fn() }));
vi.mock("@/api/adminReports", () => ({ listReports: mocks.listReports }));

const wrapperAt = (address: string) => ({ children }: { children: React.ReactNode }) => createElement(MemoryRouter, { initialEntries: [address] }, children);
const wrapper = wrapperAt("/admin/reports");

describe("useAdminReports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listReports.mockResolvedValue({ items: [], total: 60, page: 1, pageSize: 25 });
  });

  it("loads the open reports first and counts the pages", async () => {
    const { result } = renderHook(() => useAdminReports(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(mocks.listReports).toHaveBeenCalledWith({ status: "open", page: 1, pageSize: 25 });
    expect(result.current.pages).toBe(3);
  });

  it("goes back to the first page on another tab", async () => {
    const { result } = renderHook(() => useAdminReports(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    act(() => result.current.setPage(2));
    await waitFor(() => expect(mocks.listReports).toHaveBeenCalledWith({ status: "open", page: 2, pageSize: 25 }));
    act(() => result.current.setTab("closed"));
    await waitFor(() => expect(mocks.listReports).toHaveBeenLastCalledWith({ status: "closed", page: 1, pageSize: 25 }));
  });

  it("moves to the last page when the one in the URL is past it", async () => {
    mocks.listReports.mockImplementation(({ page }: { page: number }) => Promise.resolve({ items: [], total: 50, page, pageSize: 25 }));
    const { result } = renderHook(() => useAdminReports(), { wrapper: wrapperAt("/admin/reports?filter=closed&page=3") });
    expect(result.current).toMatchObject({ tab: "closed", page: 3 });
    await waitFor(() => expect(result.current.page).toBe(2));
    await waitFor(() => expect(mocks.listReports).toHaveBeenLastCalledWith({ status: "closed", page: 2, pageSize: 25 }));
  });
});
