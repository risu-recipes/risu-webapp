import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HomeEmpty } from "./homeEmpty";

const mocks = vi.hoisted(() => ({ isAdmin: false, listDiscover: vi.fn(), getOverview: vi.fn() }));

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ isAdmin: mocks.isAdmin }) }));
vi.mock("../../../api/discover", () => ({ listDiscover: mocks.listDiscover }));
vi.mock("../../../api/admin", () => ({ getOverview: mocks.getOverview }));

const renderEmpty = (props: Partial<Parameters<typeof HomeEmpty>[0]> = {}) => {
  const handlers = { onClearSearch: vi.fn(), onResetFilters: vi.fn() };
  render(
    <MemoryRouter>
      <HomeEmpty kind="none" search="" canAdd {...handlers} {...props} />
    </MemoryRouter>
  );
  return handlers;
};

describe("homeEmpty", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAdmin = false;
    mocks.listDiscover.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 1 });
    mocks.getOverview.mockResolvedValue({ users: 3 });
  });

  it("invites a user without recipes to add or import one", async () => {
    renderEmpty();
    expect(screen.getByRole("heading", { name: "No recipes yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add recipe" }).getAttribute("href")).toBe("/add-recipe");
    expect(screen.getByRole("link", { name: "Import a recipe" }).getAttribute("href")).toBe("/add-recipe?import");
    // Discover is empty, a member is not alone: nothing more is offered
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenCalledWith({ pageSize: 1 }));
    expect(screen.queryByRole("link", { name: "Browse Discover" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Invite your family" })).toBeNull();
    expect(mocks.getOverview).not.toHaveBeenCalled();
  });

  it("points to Discover once it has something to browse", async () => {
    mocks.listDiscover.mockResolvedValue({ items: [{}], total: 1, page: 1, pageSize: 1 });
    renderEmpty();
    expect((await screen.findByRole("link", { name: "Browse Discover" })).getAttribute("href")).toBe("/discover");
  });

  it("points an admin who is the only user to the invites, but not one with company", async () => {
    mocks.isAdmin = true;
    mocks.getOverview.mockResolvedValue({ users: 1 });
    renderEmpty();
    expect((await screen.findByRole("link", { name: "Invite your family" })).getAttribute("href")).toBe("/admin/invites");
  });

  it("does not invite an admin who already has company", async () => {
    mocks.isAdmin = true;
    renderEmpty();
    await waitFor(() => expect(mocks.getOverview).toHaveBeenCalled());
    expect(screen.queryByRole("link", { name: "Invite your family" })).toBeNull();
  });

  it("keeps add and import when the look-ups fail", async () => {
    mocks.isAdmin = true;
    mocks.listDiscover.mockRejectedValue(new Error("down"));
    mocks.getOverview.mockRejectedValue(new Error("down"));
    renderEmpty();
    await waitFor(() => expect(mocks.getOverview).toHaveBeenCalled());
    expect(screen.getByRole("link", { name: "Add recipe" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Import a recipe" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Browse Discover" })).toBeNull();
  });

  it("offers visitors no way to add a recipe", () => {
    renderEmpty({ canAdd: false });
    expect(screen.queryByRole("link", { name: "Add recipe" })).toBeNull();
    expect(mocks.listDiscover).not.toHaveBeenCalled();
  });

  it("names the search that found nothing and clears it", async () => {
    const { onClearSearch } = renderEmpty({ kind: "search", search: "lasagne" });
    expect(screen.getByRole("heading", { name: "No recipes match \"lasagne\"" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onClearSearch).toHaveBeenCalled();
  });

  it("resets the filters that exclude everything", async () => {
    const { onResetFilters } = renderEmpty({ kind: "filters" });
    await userEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(onResetFilters).toHaveBeenCalled();
  });
});
