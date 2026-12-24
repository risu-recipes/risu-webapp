import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makePlan, makeRule, planHousehold } from "../../../test/mealPlanFixtures";
import { makeCategory } from "../../../test/recipeFixtures";
import { Rules } from "./rules";

const mocks = vi.hoisted(() => ({ rules: { rules: undefined as unknown, error: undefined as unknown, retry: vi.fn() }, plan: undefined as unknown }));

vi.mock("./useRules", () => ({ useRules: () => mocks.rules }));
vi.mock("../usePlanInfo", () => ({ usePlanInfo: () => ({ plan: mocks.plan }) }));
vi.mock("../../../hooks/useCategories", () => ({ useCategories: () => [makeCategory({ id: "c1", name: "Soup" })] }));
vi.mock("../../../hooks/useLabels", () => ({ useLabels: () => ({ labels: [{ id: "l1", text: "Want to try", color: "sky", icon: "flag", position: 0 }] }) }));

const renderPage = () =>
  render(
    <MemoryRouter>
      <Rules />
    </MemoryRouter>
  );

describe("meal plan rules", () => {
  beforeEach(() => {
    mocks.plan = makePlan({ household: planHousehold });
    mocks.rules = {
      rules: [makeRule(), makeRule({ id: "rule2", name: "Soup Sunday", slotIds: ["lunch"], weekdays: [7], maxTotalMinutes: null, noRepeatDays: null, categoryIds: ["c1"], matchCount: 0, broken: true }), makeRule({ id: "rule3", name: "Try something new", labelId: "l1", maxTotalMinutes: null, noRepeatDays: null, matchCount: 1 })],
      error: undefined,
      retry: vi.fn(),
    };
  });

  it("lists each rule with when it applies, its filters and how many recipes match", () => {
    renderPage();
    const card = screen.getByRole("link", { name: "Edit rule Weeknight dinners" });
    expect(card.getAttribute("href")).toBe("/meal-plan/rules/rule1");
    expect(within(card).getByText("Mon–Thu · Dinner")).toBeTruthy();
    expect(within(card).getByText("max 30 min")).toBeTruthy();
    expect(within(card).getByText("no repeats 14 days")).toBeTruthy();
    expect(within(card).getByText("23 recipes match")).toBeTruthy();
  });

  it("shows the filters as neutral chips, not the faint soft ones", () => {
    renderPage();
    const card = screen.getByRole("link", { name: "Edit rule Weeknight dinners" });
    const chip = within(card).getByText("max 30 min").closest(".chip");
    expect(chip?.classList.contains("chip--secondary")).toBe(true);
    expect(chip?.classList.contains("chip--soft")).toBe(false);
  });

  it("says what is wrong with a broken rule", () => {
    renderPage();
    const card = screen.getByRole("link", { name: "Edit rule Soup Sunday" });
    expect(card.querySelector("[data-broken=true]")).not.toBeNull();
    expect(within(card).getByText("A category of this rule was deleted")).toBeTruthy();
    expect(within(card).getByText("0 recipes match")).toBeTruthy();
  });

  it("names whose labels count", () => {
    renderPage();
    const card = screen.getByRole("link", { name: "Edit rule Try something new" });
    expect(within(card).getByText("label Want to try")).toBeTruthy();
    expect(within(card).getByText("anyone in Home")).toBeTruthy();
    expect(within(card).getByText("1 recipe matches")).toBeTruthy();
  });

  it("leads to a new rule", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "New rule" }).getAttribute("href")).toBe("/meal-plan/rules/new");
  });

  it("cannot add a rule past the limit and says why", () => {
    mocks.rules = { rules: Array.from({ length: 30 }, (_, index) => makeRule({ id: `rule${index}`, name: `Rule ${index}` })), error: undefined, retry: vi.fn() };
    renderPage();
    expect(screen.queryByRole("link", { name: "New rule" })).toBeNull();
    expect(screen.getByRole("button", { name: "New rule" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("A plan can have up to 30 rules. Delete one to add a new one.")).toBeTruthy();
  });

  it("explains an empty list", () => {
    mocks.rules = { rules: [], error: undefined, retry: vi.fn() };
    renderPage();
    expect(screen.getByText(/no rules yet/)).toBeTruthy();
  });
});
