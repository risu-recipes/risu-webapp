import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FillDialog } from "./fillDialog";

const onFill = vi.fn();
const mocks = vi.hoisted(() => ({ listRules: vi.fn() }));

vi.mock("@/api/mealPlan", () => ({ listRules: mocks.listRules }));

describe("fill dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onFill.mockResolvedValue(true);
    mocks.listRules.mockResolvedValue([{ id: "r1" }]);
  });

  it("fills the empty slots or regenerates", async () => {
    render(<FillDialog range={{ from: "2026-12-16", to: "2026-12-20" }} isPending={false} onFill={onFill} onClose={vi.fn()} />);
    expect(await screen.findByText(/from 16 – 20 Dec/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Fill empty slots" }));
    expect(onFill).toHaveBeenLastCalledWith({ from: "2026-12-16", to: "2026-12-20" }, false);
    await userEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(onFill).toHaveBeenLastCalledWith({ from: "2026-12-16", to: "2026-12-20" }, true);
  });

  it("cannot fill days that are past", async () => {
    render(<FillDialog range={null} isPending={false} onFill={onFill} onClose={vi.fn()} />);
    expect((await screen.findByRole("button", { name: "Fill empty slots" })).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(/This month is over/)).toBeTruthy();
  });

  it("leads to a new rule when there is none to fill with", async () => {
    mocks.listRules.mockResolvedValue([]);
    render(
      <MemoryRouter>
        <FillDialog range={{ from: "2026-12-16", to: "2026-12-20" }} isPending={false} onFill={onFill} onClose={vi.fn()} />
      </MemoryRouter>
    );
    expect(await screen.findByText(/There are no rules yet/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "New rule" }).getAttribute("href")).toBe("/meal-plan/rules/new");
    expect(screen.queryByRole("button", { name: "Fill empty slots" })).toBeNull();
  });
});
