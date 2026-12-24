import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEntry, makePlan, makeView, planHousehold } from "../../../test/mealPlanFixtures";
import { AddToMealPlanSheet } from "./addToMealPlanSheet";

const mocks = vi.hoisted(() => ({
  api: { getMealPlan: vi.fn(), addEntry: vi.fn() },
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../api/mealPlan", () => mocks.api);
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<typeof import("@heroui/react")>()), toast: mocks.toast }));

const onOpenChange = vi.fn();
const renderSheet = () => render(<AddToMealPlanSheet recipeId="r1" isOpen onOpenChange={onOpenChange} />);

async function pickDay(date: string) {
  const day = await screen.findByLabelText("Day");
  await userEvent.clear(day);
  await userEvent.type(day, date);
}

describe("add to meal plan sheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.api.getMealPlan.mockResolvedValue(makeView([]));
    mocks.api.addEntry.mockResolvedValue({});
  });

  it("puts the recipe into the chosen day and slot and closes", async () => {
    renderSheet();
    await pickDay("2026-12-19");
    await userEvent.click(await screen.findByRole("radio", { name: "Dinner" }));
    await userEvent.click(screen.getByRole("button", { name: "Add to plan" }));
    expect(mocks.api.addEntry).toHaveBeenCalledWith({ date: "2026-12-19", slotId: "dinner", recipeId: "r1" });
    expect(mocks.toast.success).toHaveBeenCalledWith("Added to the meal plan");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("starts on the first slot", async () => {
    renderSheet();
    await pickDay("2026-12-19");
    await userEvent.click(await screen.findByRole("button", { name: "Add to plan" }));
    expect(mocks.api.addEntry).toHaveBeenCalledWith(expect.objectContaining({ slotId: "breakfast" }));
  });

  it("says what the slot holds, as the add replaces it", async () => {
    mocks.api.getMealPlan.mockResolvedValue(makeView([makeEntry({ date: "2026-12-19", slotId: "dinner", title: "Pasta" })]));
    renderSheet();
    await pickDay("2026-12-19");
    await userEvent.click(await screen.findByRole("radio", { name: "Dinner" }));
    expect(await screen.findByText("Replaces “Pasta” in this slot.")).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: "Lunch" }));
    expect(screen.queryByText(/Replaces/)).toBeNull();
  });

  it("tells a household that everyone sees it", async () => {
    mocks.api.getMealPlan.mockResolvedValue(makeView([], makePlan({ household: planHousehold })));
    renderSheet();
    expect(await screen.findByText("Everyone in your household sees it in the plan.")).toBeTruthy();
  });

  it("keeps the sheet open and says so when adding failed", async () => {
    mocks.api.addEntry.mockRejectedValue(new Error("offline"));
    renderSheet();
    await userEvent.click(await screen.findByRole("button", { name: "Add to plan" }));
    expect(mocks.toast.danger).toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("cannot add on a day that is not a date", async () => {
    renderSheet();
    const day = await screen.findByLabelText("Day");
    await userEvent.clear(day);
    expect((screen.getByRole("button", { name: "Add to plan" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
