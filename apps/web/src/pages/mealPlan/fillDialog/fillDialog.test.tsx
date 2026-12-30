import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { refreshAi } from "@/hooks/useAi";
import { useChat } from "@/utils/aiChat/chatStore";
import { FillDialog } from "./fillDialog";

const onFill = vi.fn();
const mocks = vi.hoisted(() => ({ listRules: vi.fn(), getAi: vi.fn(async () => ({ available: false })) }));

vi.mock("@/api/ai", () => ({ getAi: mocks.getAi }));
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/api/mealPlan", () => ({ listRules: mocks.listRules }));

describe("fill dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onFill.mockResolvedValue(true);
    mocks.listRules.mockResolvedValue([{ id: "r1" }]);
  });

  it("fills the empty slots or regenerates", async () => {
    render(<FillDialog range={{ from: "2026-12-16", to: "2026-12-20" }} isPending={false} onFill={onFill} onClose={vi.fn()} />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/from 16 – 20 Dec/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Fill empty slots" }));
    expect(onFill).toHaveBeenLastCalledWith({ from: "2026-12-16", to: "2026-12-20" }, false);
    await userEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(onFill).toHaveBeenLastCalledWith({ from: "2026-12-16", to: "2026-12-20" }, true);
  });

  it("cannot fill days that are past", async () => {
    render(<FillDialog range={null} isPending={false} onFill={onFill} onClose={vi.fn()} />, { wrapper: MemoryRouter });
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

  it("leads to filling with AI, only where the server has it", async () => {
    render(<FillDialog range={null} isPending={false} onFill={onFill} onClose={vi.fn()} />, { wrapper: MemoryRouter });
    expect(screen.queryByRole("option", { name: /Fill with AI/ })).toBeNull();
    mocks.getAi.mockResolvedValue({ available: true });
    act(() => refreshAi());
    await userEvent.click(await screen.findByRole("option", { name: /Fill with AI/ }));
    const { result } = renderHook(useChat);
    expect(result.current.isPlanning).toBe(true);
  });
});
