import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderHookWithProviders } from "@/test/renderWithProviders";
import { useAdminListPaging, useAdminListParams } from "./useAdminListParams";

const filters = ["all", "admins", "suspended"] as const;

const render = (route: string) => {
  const view = renderHookWithProviders(() => useAdminListParams(filters), { route });
  return { ...view, address: () => view.router.state.location.pathname + view.router.state.location.search };
};

describe("useAdminListParams", () => {
  it("reads the search, the filter and the page from the address", () => {
    expect(render("/admin/users?q=mia&filter=suspended&page=3").result.current).toMatchObject({ search: "mia", filter: "suspended", page: 3 });
  });

  it("starts at the first page without a filter, also for an address that makes no sense", () => {
    for (const route of ["/admin/users", "/admin/users?filter=nonsense&page=x", "/admin/users?filter=all&page=-2"]) {
      expect(render(route).result.current).toMatchObject({ search: "", filter: undefined, page: 1 });
    }
  });

  it("puts a choice in the address and leaves out what is the default", async () => {
    const { result, address } = render("/admin/users");
    await act(async () => result.current.show("mia", "admins", 2));
    expect(address()).toBe("/admin/users?q=mia&filter=admins&page=2");
    await act(async () => result.current.show("", "all", 1));
    expect(address()).toBe("/admin/users");
  });
});

describe("useAdminListPaging", () => {
  const list = (page: number, total: number, counts = { all: total }) => ({ page, pageSize: 25, total, counts });
  const renderPaging = (route: string, initial?: ReturnType<typeof list>) => {
    const view = renderHookWithProviders(
      ({ data }: { data?: ReturnType<typeof list> }) => useAdminListPaging(data, useAdminListParams(filters)),
      { route, initialProps: { data: initial } }
    );
    return { ...view, address: () => view.router.state.location.search };
  };

  it("counts the pages of the list", () => {
    expect(renderPaging("/admin/users", list(1, 51)).result.current.pages).toBe(3);
    expect(renderPaging("/admin/users").result.current.pages).toBe(1);
  });

  it("moves back to the last page when the one in the address is past the end, and keeps the search and filter", async () => {
    const { address } = renderPaging("/admin/users?q=mia&filter=admins&page=3", list(3, 26));
    await waitFor(() => expect(address()).toBe("?q=mia&filter=admins&page=2"));
  });

  it("waits for the list of the page in the address before it moves", async () => {
    const { address } = renderPaging("/admin/users?page=3", list(1, 26));
    await act(async () => {});
    expect(address()).toBe("?page=3");
  });

  it("keeps the counts while the next list loads", () => {
    const { result, rerender } = renderPaging("/admin/users", list(1, 51));
    rerender({ data: undefined });
    expect(result.current.counts).toEqual({ all: 51 });
  });
});
