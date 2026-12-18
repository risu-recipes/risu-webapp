import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { HomeEmpty } from "./homeEmpty";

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
  it("invites a user without recipes to add one", () => {
    renderEmpty();
    expect(screen.getByRole("heading", { name: "No recipes yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add recipe" }).getAttribute("href")).toBe("/add-recipe");
  });

  it("offers visitors no way to add a recipe", () => {
    renderEmpty({ canAdd: false });
    expect(screen.queryByRole("link", { name: "Add recipe" })).toBeNull();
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
