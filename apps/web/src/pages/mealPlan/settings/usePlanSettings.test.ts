import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { usePlanSettings } from "./usePlanSettings";

const mocks = vi.hoisted(() => ({
  saveFillDays: vi.fn(),
  saveShowPastDays: vi.fn(),
  saveSlots: vi.fn(),
  saveUseUpIngredients: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/api/mealPlan", () => mocks);
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const render = () => {
  const reload = vi.fn();
  return { reload, ...renderHook(() => usePlanSettings(reload, 7)) };
};

describe("usePlanSettings", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("saves the slots for the version on screen, tells it and loads the plan again", async () => {
    const { result, reload } = render();
    const slots = [{ name: "Brunch" }];
    await act(async () => expect(await result.current.changeSlots(slots as never, "Slot added")).toBe(true));
    expect(mocks.saveSlots).toHaveBeenCalledWith(slots, 7);
    expect(mocks.toast.success).toHaveBeenCalledWith("Slot added");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("loads the plan again when someone changed it meanwhile, and says so", async () => {
    mocks.saveSlots.mockRejectedValue(new ApiRequestError(409, "plan_changed", "x"));
    const { result, reload } = render();
    await act(async () => expect(await result.current.changeSlots([])).toBe(false));
    expect(mocks.toast.danger).toHaveBeenCalledWith("The slots were changed on another device. Check them and try again.");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("leaves the plan as it is after any other failure", async () => {
    mocks.saveFillDays.mockRejectedValue(new ApiRequestError(0, "network", "x"));
    const { result, reload } = render();
    await act(async () => expect(await result.current.changeFillDays(5)).toBe(false));
    expect(mocks.toast.danger).toHaveBeenCalledWith("No connection. Check your internet and try again.");
    expect(reload).not.toHaveBeenCalled();
  });
});
