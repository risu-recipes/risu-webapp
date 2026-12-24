import type { CookedEvent } from "@risu/shared/recipe";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CookedCount } from "./cookedCount";

const mocks = vi.hoisted(() => ({
  events: [] as CookedEvent[],
  remove: vi.fn(),
}));

describe("cookedCount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.events = [];
    mocks.remove.mockResolvedValue(true);
  });

  it("says nothing before the first time it was cooked", () => {
    render(<CookedCount cooked={mocks} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("lists every entry newest first, with who cooked, and deletes only the own ones", async () => {
    mocks.events = [
      { id: "e1", recipeId: "r1", cookedAt: new Date(2025, 10, 24, 12).toISOString(), userId: "u1", userName: "Jan", username: "jan", own: true },
      { id: "e2", recipeId: "r1", cookedAt: new Date(2025, 11, 1, 12).toISOString(), userId: "u2", userName: "Mia", username: "mia", own: false },
      { id: "e3", recipeId: "r1", cookedAt: new Date(2025, 11, 2, 12).toISOString(), userId: "u1", userName: "Jan", username: "jan", own: true },
    ];
    render(<MemoryRouter><CookedCount cooked={mocks} /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: "Cooked 3×" }));
    const rows = within(await screen.findByRole("list", { name: "Cooking history" })).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText("You")).toBeTruthy();
    expect(within(rows[1]).getByRole("link", { name: "Mia" }).getAttribute("href")).toBe("/u/mia");
    expect(within(rows[1]).queryByRole("button")).toBeNull();
    await userEvent.click(within(rows[2]).getByRole("button", { name: /Remove the entry of/ }));
    expect(mocks.remove).toHaveBeenCalledWith(mocks.events[0]);
  });

  it("keeps the sheet open when the last entry was deleted", async () => {
    mocks.events = [{ id: "e1", recipeId: "r1", cookedAt: new Date(2025, 11, 1, 12).toISOString(), userId: "u1", userName: "Jan", username: "jan", own: true }];
    const { rerender } = render(<CookedCount cooked={mocks} />);
    await userEvent.click(screen.getByRole("button", { name: "Cooked 1×" }));
    const dialog = await screen.findByRole("dialog", { name: "Cooking history" });
    mocks.events = [];
    rerender(<CookedCount cooked={mocks} />);
    expect(within(dialog).getByText("Not cooked yet")).toBeTruthy();
  });
});
