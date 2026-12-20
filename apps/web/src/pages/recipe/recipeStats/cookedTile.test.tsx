import type { CookedEvent } from "@risu/shared/recipe";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CookedTile } from "./cookedTile";

const mocks = vi.hoisted(() => ({
  events: [] as Partial<CookedEvent>[],
  pressedToday: false,
  cookedNow: vi.fn(),
  remove: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../hooks/useCooked", () => ({ useCooked: () => ({ events: mocks.events, cookedNow: mocks.cookedNow, remove: mocks.remove, pressedToday: mocks.pressedToday }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

describe("cookedTile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.events = [];
    mocks.pressedToday = false;
    mocks.cookedNow.mockResolvedValue(undefined);
    mocks.remove.mockResolvedValue(true);
  });

  it("has no history button before the first time it was cooked", () => {
    render(<CookedTile recipeId="r1" />);
    expect(screen.queryByRole("button", { name: "Show cooking history" })).toBeNull();
  });

  it("lists every entry newest first, with who cooked, and deletes only the own ones", async () => {
    mocks.events = [
      { id: "e1", cookedAt: new Date(2025, 10, 24, 12).toISOString(), userId: "u1", userName: "Jan", username: "jan", own: true },
      { id: "e2", cookedAt: new Date(2025, 11, 1, 12).toISOString(), userId: "u2", userName: "Mia", username: "mia", own: false },
      { id: "e3", cookedAt: new Date(2025, 11, 2, 12).toISOString(), userId: "u1", userName: "Jan", username: "jan", own: true },
    ];
    render(<MemoryRouter><CookedTile recipeId="r1" /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: "Show cooking history" }));
    const rows = within(await screen.findByRole("list", { name: "Cooking history" })).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText("You")).toBeTruthy();
    expect(within(rows[1]).getByRole("link", { name: "Mia" }).getAttribute("href")).toBe("/u/mia");
    expect(within(rows[1]).queryByRole("button")).toBeNull();
    await userEvent.click(within(rows[2]).getByRole("button", { name: /Remove the entry of/ }));
    expect(mocks.remove).toHaveBeenCalledWith(mocks.events[0]);
  });

  it("keeps the history reachable once it was cooked today", async () => {
    mocks.pressedToday = true;
    mocks.events = [{ id: "e1", cookedAt: new Date(2025, 11, 1, 12).toISOString(), userId: "u1", userName: "Jan", username: "jan", own: true }];
    render(<MemoryRouter><CookedTile recipeId="r1" /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: "Show cooking history" }));
    expect(await screen.findByRole("list", { name: "Cooking history" })).toBeTruthy();
  });

  it("says a recipe was not cooked yet", () => {
    render(<CookedTile recipeId="r1" />);
    expect(screen.getByText("Not cooked yet")).toBeTruthy();
    expect(screen.getByText("–")).toBeTruthy();
  });

  it("shows how often and when it was last cooked", () => {
    mocks.events = [{ id: "e1", cookedAt: new Date(2025, 10, 24, 12).toISOString() }, { id: "e2", cookedAt: new Date(2025, 11, 1, 12).toISOString() }];
    render(<CookedTile recipeId="r1" />);
    expect(screen.getByText("Cooked 2×")).toBeTruthy();
    expect(screen.getByText("1 Dec 2025")).toBeTruthy();
  });

  it("logs the recipe as cooked", async () => {
    render(<CookedTile recipeId="r1" />);
    await userEvent.click(screen.getByRole("button", { name: "Cooked it" }));
    expect(mocks.cookedNow).toHaveBeenCalled();
  });

  it("tells when logging failed", async () => {
    mocks.cookedNow.mockRejectedValue(new Error("offline"));
    render(<CookedTile recipeId="r1" />);
    await userEvent.click(screen.getByRole("button", { name: "Cooked it" }));
    expect(mocks.toast.danger).toHaveBeenCalled();
  });

  it("shows Cooked today instead of the button once it was pressed", () => {
    mocks.events = [{ id: "e1", cookedAt: new Date(2025, 11, 1, 12).toISOString() }, { id: "e2", cookedAt: new Date(2025, 11, 2, 12).toISOString() }];
    mocks.pressedToday = true;
    render(<CookedTile recipeId="r1" />);
    expect(screen.getByText("Cooked today")).toBeTruthy();
    expect(screen.getByText("Cooked 2×")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cooked it" })).toBeNull();
  });
});
