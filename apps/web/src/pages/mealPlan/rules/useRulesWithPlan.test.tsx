import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makePlan, makeRule } from "@/test/mealPlanFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { RuleEdit } from "../ruleEdit/ruleEdit";
import { Rules } from "./rules";

const mocks = vi.hoisted(() => ({ listRules: vi.fn(), getMealPlan: vi.fn() }));

vi.mock("@/api/mealPlan", () => ({ listRules: mocks.listRules, getMealPlan: mocks.getMealPlan, previewRule: () => new Promise(() => {}) }));
vi.mock("@/api/categories", () => ({ listCategories: () => Promise.resolve([]) }));
vi.mock("@/api/labels", () => ({ listLabels: () => Promise.resolve([]) }));

describe("the rule pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listRules.mockResolvedValue([makeRule()]);
    mocks.getMealPlan.mockResolvedValue({ plan: makePlan(), entries: [] });
  });

  it("offers to try again when only the plan could not be loaded", async () => {
    mocks.getMealPlan.mockRejectedValueOnce(new Error("offline"));
    renderWithProviders(<Rules />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Edit rule Weeknight dinners" })).toBeTruthy();
  });

  it("does so for a single rule, too", async () => {
    mocks.getMealPlan.mockRejectedValueOnce(new Error("offline"));
    renderWithProviders(<RuleEdit />, { route: "/meal-plan/rules/rule1", path: "/meal-plan/rules/:id" });
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByDisplayValue("Weeknight dinners")).toBeTruthy();
  });

  it("offers to try again when the rules could not be loaded", async () => {
    mocks.listRules.mockRejectedValue(new Error("offline"));
    renderWithProviders(<Rules />);
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
