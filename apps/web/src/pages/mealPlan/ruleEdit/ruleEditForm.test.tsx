import type { ComponentProps } from "react";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makePlan, planHousehold } from "@/test/mealPlanFixtures";
import { makeCategory } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { emptyRuleForm } from "../utils/ruleForm";
import { RuleEditForm } from "./ruleEditForm";

const mocks = vi.hoisted(() => ({
  api: { createRule: vi.fn(), replaceRule: vi.fn(), deleteRule: vi.fn(), previewRule: vi.fn() },
  toast: { success: vi.fn(), danger: vi.fn() },
  navigate: vi.fn(),
}));

vi.mock("@/api/mealPlan", () => mocks.api);
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<typeof import("@heroui/react")>()), toast: mocks.toast }));
vi.mock("react-router", async (importOriginal) => ({ ...(await importOriginal<typeof import("react-router")>()), useNavigate: () => mocks.navigate }));

const plan = makePlan();
const categories = [makeCategory({ id: "c1", name: "Pasta" }), makeCategory({ id: "c2", name: "Soup" })];

const renderForm = (ruleId?: string, extra: Partial<ComponentProps<typeof RuleEditForm>> = {}) =>
  renderWithProviders(
    <RuleEditForm ruleId={ruleId} initial={{ ...emptyRuleForm("breakfast"), ...(ruleId ? { name: "Weeknight dinners", slotIds: ["dinner"], weekdays: [1, 2, 3, 4], maxTotalMinutes: 30 } : {}) }} plan={plan} categories={categories} labels={[]} {...extra} />,
    { otherRoutes: { "/meal-plan": "The week" } }
  );

describe("rule editor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.api.previewRule.mockResolvedValue({ matchCount: 23 });
    mocks.api.createRule.mockResolvedValue({});
    mocks.api.replaceRule.mockResolvedValue({});
    mocks.api.deleteRule.mockResolvedValue(undefined);
  });

  it("shows how many recipes match, and asks again when a filter changes", async () => {
    renderForm();
    expect(await screen.findByText("23 recipes match")).toBeTruthy();
    mocks.api.previewRule.mockResolvedValue({ matchCount: 4 });
    await userEvent.click(screen.getByRole("button", { name: "Pasta" }));
    expect(await screen.findByText("4 recipes match", {}, { timeout: 2000 })).toBeTruthy();
    expect(mocks.api.previewRule).toHaveBeenLastCalledWith(expect.objectContaining({ categoryIds: ["c1"] }), expect.anything());
  });

  it("also picks from Discover once switched on", async () => {
    renderForm("r1");
    const discover = await screen.findByRole<HTMLInputElement>("switch", { name: "Recipes from Discover" });
    expect(discover.checked).toBe(false);
    await userEvent.click(discover);
    await waitFor(() => expect(mocks.api.previewRule).toHaveBeenLastCalledWith(expect.objectContaining({ includeDiscover: true }), expect.anything()), { timeout: 2000 });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.api.replaceRule).toHaveBeenCalledWith("r1", expect.objectContaining({ includeDiscover: true }));
  });

  it("previews an existing rule by its id, so another member's \"only mine\" counts their labels", async () => {
    renderForm("r1");
    expect(await screen.findByText("23 recipes match")).toBeTruthy();
    expect(mocks.api.previewRule).toHaveBeenLastCalledWith(expect.objectContaining({ ruleId: "r1" }), expect.anything());
  });

  it("names the creator on the \"only mine\" option of another member's rule", async () => {
    const label = { id: "l1", text: "Quick", color: "sky", icon: "flag", position: 0 } as const;
    renderWithProviders(
      <RuleEditForm ruleId="r1" initial={{ ...emptyRuleForm("dinner"), name: "Dinner", labelId: "l1", labelScope: "mine" }} plan={makePlan({ household: planHousehold })} categories={categories} labels={[{ ...label }]} creator={{ name: "Anna" }} />
    );
    expect(await screen.findByRole("radio", { name: "Only Anna's" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Only mine" })).toBeNull();
  });

  it("asks whose labels count only once a label is chosen", async () => {
    const label = { id: "l1", text: "Quick", color: "sky", icon: "flag", position: 0 } as const;
    renderForm(undefined, { plan: makePlan({ household: planHousehold }), labels: [{ ...label }] });
    expect(await screen.findByText("23 recipes match")).toBeTruthy();
    expect(screen.queryByText("Whose labels count")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Any label/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Quick" }));
    expect(await screen.findByRole("radio", { name: "Only mine" })).toBeTruthy();
  });

  it("asks for a name before saving", async () => {
    renderForm();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Give the rule a name.")).toBeTruthy();
    expect(mocks.api.createRule).not.toHaveBeenCalled();
  });

  it("asks for a slot and a weekday", async () => {
    renderForm();
    await userEvent.type(screen.getByRole("textbox", { name: /Name/ }), "Lunches");
    await userEvent.click(screen.getByRole("button", { name: "Breakfast" }));
    for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) await userEvent.click(screen.getByRole("button", { name: day }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Pick at least one slot.")).toBeTruthy();
    expect(screen.getByText("Pick at least one weekday.")).toBeTruthy();
    expect(mocks.api.createRule).not.toHaveBeenCalled();
  });

  it("creates a rule with its slots, weekdays and filters and returns to the list", async () => {
    renderForm();
    await userEvent.type(screen.getByRole("textbox", { name: /Name/ }), "  Weekend soup ");
    await userEvent.click(screen.getByRole("button", { name: "Breakfast" }));
    await userEvent.click(screen.getByRole("button", { name: "Lunch" }));
    for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri"]) await userEvent.click(screen.getByRole("button", { name: day }));
    await userEvent.click(screen.getByRole("button", { name: "Soup" }));
    await userEvent.click(screen.getByRole("switch", { name: "No repeats within" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.api.createRule).toHaveBeenCalled());
    expect(mocks.api.createRule).toHaveBeenCalledWith(expect.objectContaining({ name: "Weekend soup", slotIds: ["lunch"], weekdays: [6, 7], categoryIds: ["c2"], noRepeatDays: 14, maxTotalMinutes: null, labelId: null }));
    expect(mocks.navigate).toHaveBeenCalledWith("/meal-plan/rules", { replace: true });
  });

  it("saves changes to an existing rule", async () => {
    renderForm("rule1");
    const name = screen.getByRole("textbox", { name: /Name/ });
    await userEvent.clear(name);
    await userEvent.type(name, "Quick dinners");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.api.replaceRule).toHaveBeenCalledWith("rule1", expect.objectContaining({ name: "Quick dinners", maxTotalMinutes: 30 })));
  });

  it("deletes a rule after asking", async () => {
    renderForm("rule1");
    await userEvent.click(screen.getByRole("button", { name: "Delete rule" }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.api.deleteRule).toHaveBeenCalledWith("rule1"));
    expect(mocks.navigate).toHaveBeenCalledWith("/meal-plan/rules", { replace: true });
  });

  it("has no delete button for a new rule", () => {
    renderForm();
    expect(screen.queryByRole("button", { name: "Delete rule" })).toBeNull();
  });

  it("asks before it is left with changes, and not without", async () => {
    const { router } = renderForm("rule1");
    const monday = screen.getByRole("button", { name: "Mon" });
    // Off and on again is no change
    await userEvent.click(monday);
    await userEvent.click(monday);
    await userEvent.type(screen.getByRole("textbox", { name: /Name/ }), "!");
    await act(() => router.navigate("/meal-plan"));
    const question = await screen.findByRole("alertdialog", { name: "Discard your changes?" });
    await userEvent.click(within(question).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("textbox", { name: /Name/ })).toHaveProperty("value", "Weeknight dinners!");
    await userEvent.type(screen.getByRole("textbox", { name: /Name/ }), "{Backspace}");
    await act(() => router.navigate("/meal-plan"));
    expect(await screen.findByText("The week")).toBeTruthy();
  });
});
