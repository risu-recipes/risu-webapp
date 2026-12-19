import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CookedTile } from "./cookedTile";

const mocks = vi.hoisted(() => ({
  events: [] as { id: string; cookedAt: string }[],
  pressedToday: false,
  cookedNow: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../hooks/useCooked", () => ({ useCooked: () => ({ events: mocks.events, cookedNow: mocks.cookedNow, pressedToday: mocks.pressedToday }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

describe("cookedTile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.events = [];
    mocks.pressedToday = false;
    mocks.cookedNow.mockResolvedValue(undefined);
  });

  it("says a recipe was not cooked yet", () => {
    render(<CookedTile recipeId="r1" />);
    expect(screen.getByText("Not cooked yet")).toBeTruthy();
    expect(screen.getByText("–")).toBeTruthy();
  });

  it("shows how often and when it was last cooked", () => {
    mocks.events = [{ id: "e1", cookedAt: "2025-11-24T18:00:00Z" }, { id: "e2", cookedAt: "2025-12-01T18:00:00Z" }];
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
    mocks.events = [{ id: "e1", cookedAt: "2025-12-01T18:00:00Z" }, { id: "e2", cookedAt: "2025-12-02T18:00:00Z" }];
    mocks.pressedToday = true;
    render(<CookedTile recipeId="r1" />);
    expect(screen.getByText("Cooked today")).toBeTruthy();
    expect(screen.getByText("Cooked 2×")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cooked it" })).toBeNull();
  });
});
