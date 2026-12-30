import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEntry, makePlan, makeView } from "@/test/mealPlanFixtures";
import { AddToListSheet } from "./addToListSheet";

const mocks = vi.hoisted(() => ({ api: { getMealPlan: vi.fn(), addRangeToList: vi.fn() } }));

vi.mock("@/api/mealPlan", () => mocks.api);

const entries = [
  makeEntry({ id: "e1", date: "2026-12-15", slotId: "dinner", title: "Green curry", recipeId: "r1" }),
  makeEntry({ id: "e2", date: "2026-12-16", slotId: "lunch", title: "Lentil salad", recipeId: "r2", recipe: { title: "Lentil salad", totalTime: 600, difficulty: 1, servings: 2, hasCover: false, coverThumbUrl: null, coverPosition: { x: 50, y: 50 }, imageVersion: 0, categoryIds: [] } }),
  makeEntry({ id: "e3", date: "2026-12-17", slotId: "dinner", title: "Leftovers", recipeId: null, recipe: null }),
];

const renderSheet = () =>
  render(
    <MemoryRouter>
      <AddToListSheet initialRange={{ from: "2026-12-14", to: "2026-12-20" }} today="2026-12-16" slots={makePlan().slots} onClose={vi.fn()} />
    </MemoryRouter>
  );

describe("add to shopping list sheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.api.getMealPlan.mockResolvedValue(makeView(entries));
    mocks.api.addRangeToList.mockResolvedValue({
      list: {},
      added: [{ recipeId: "r1", title: "Green curry", servings: 8, amountMultiplier: 2, ingredientCount: 9 }],
      skipped: [{ entryId: "e3", date: "2026-12-17", title: "Leftovers", reason: "manual" }],
    });
  });

  it("lists the planned recipes with where they are planned, leaving out texts", async () => {
    renderSheet();
    const list = await screen.findByRole("list", { name: "Planned recipes" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("Tue 15 · Dinner")).toBeTruthy();
    expect(within(rows[1]).getByText("Wed 16 · Lunch")).toBeTruthy();
  });

  it("asks how often to buy a recipe that does not say what it makes", async () => {
    mocks.api.getMealPlan.mockResolvedValue(makeView([makeEntry({ id: "e9", date: "2026-12-15", title: "Stew", recipeId: "r9", recipe: { title: "Stew", totalTime: 0, difficulty: 0, servings: 0, hasCover: false, coverThumbUrl: null, coverPosition: { x: 50, y: 50 }, imageVersion: 0, categoryIds: [] } })]));
    renderSheet();
    const rows = within(await screen.findByRole("list", { name: "Planned recipes" })).getAllByRole("listitem");
    expect(within(rows[0]).getByRole<HTMLInputElement>("textbox", { name: "Amount of Stew" }).value).toBe("1");
  });

  it("adds the range with the servings that were changed and shows what was added and left out", async () => {
    renderSheet();
    await screen.findByRole("list", { name: "Planned recipes" });
    await userEvent.click(screen.getAllByRole("button", { name: /Increase/ })[0]);
    await userEvent.click(screen.getByRole("button", { name: "Add to list" }));
    expect(mocks.api.addRangeToList).toHaveBeenCalledWith({ from: "2026-12-14", to: "2026-12-20", servings: [{ recipeId: "r1", servings: 5 }] });
    expect(await screen.findByText("Added 1 recipe to the shopping list")).toBeTruthy();
    expect(screen.getByText("9 ingredients")).toBeTruthy();
    expect(screen.getByText("not a recipe")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open shopping list" }).getAttribute("href")).toBe("/shopping-list");
  });

  it("keeps the last servings when a field is emptied, and sends no number for it", async () => {
    renderSheet();
    await screen.findByRole("list", { name: "Planned recipes" });
    const field = screen.getByRole("textbox", { name: "Servings of Green curry" }) as HTMLInputElement;
    await userEvent.clear(field);
    await userEvent.click(screen.getByRole("button", { name: "Add to list" }));
    expect(field.value).toBe("4");
    expect(mocks.api.addRangeToList).toHaveBeenCalledWith({ from: "2026-12-14", to: "2026-12-20", servings: [] });
  });

  it("jumps to a preset range", async () => {
    renderSheet();
    await screen.findByRole("list", { name: "Planned recipes" });
    await userEvent.click(screen.getByRole("button", { name: "Next 7 days" }));
    expect(mocks.api.getMealPlan).toHaveBeenLastCalledWith("2026-12-16", "2026-12-22");
  });

  it("does not allow adding when the range is wrong", async () => {
    renderSheet();
    await screen.findByRole("list", { name: "Planned recipes" });
    const to = screen.getByLabelText("To");
    await userEvent.clear(to);
    await userEvent.type(to, "2026-12-01");
    expect(screen.getByText(/Pick a first day/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Add to list" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
