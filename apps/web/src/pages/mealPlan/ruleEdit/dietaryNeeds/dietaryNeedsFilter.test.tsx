import type { FC } from "react";
import type { RuleNeeds } from "@/pages/mealPlan/utils/ruleForm";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/renderWithProviders";
import { DietaryNeedsFilter } from "./dietaryNeedsFilter";

const mocks = vi.hoisted(() => ({ getDietaryNeeds: vi.fn(), getHousehold: vi.fn(), user: { id: "u1", username: "jan", displayName: "Jan", name: "Jan" }, onChange: vi.fn() }));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/api/dietaryNeeds", () => ({ getDietaryNeeds: mocks.getDietaryNeeds }));
vi.mock("@/api/household", () => ({ getHousehold: mocks.getHousehold }));

const Filter: FC<{ initial: Partial<RuleNeeds>; isShared: boolean }> = ({ initial, isShared }) => {
  const [rule, setRule] = useState<RuleNeeds>({ diet: null, avoids: [], ignoreDietaryNeeds: false, ...initial });
  mocks.onChange(rule);
  return <DietaryNeedsFilter rule={rule} isShared={isShared} onChange={(patch) => setRule((current) => ({ ...current, ...patch }))} />;
};
const renderFilter = (initial: Partial<RuleNeeds> = {}, isShared = true) => renderWithProviders(<Filter initial={initial} isShared={isShared} />);

async function openSheet(field: RegExp, name: string) {
  await userEvent.click(screen.getByRole("button", { name: field }));
  return within(await screen.findByRole("dialog", { name }));
}
const openDiet = () => openSheet(/^Extra diet/, "Extra diet");
const openContents = () => openSheet(/^Also must not contain/, "Also must not contain");
const lines = (sheet: ReturnType<typeof within>) => sheet.queryAllByRole("listitem").map((line: HTMLElement) => line.textContent);

describe("dietary needs of a rule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getHousehold.mockResolvedValue({
      members: [
        { userId: "u1", displayName: "Jan", dietaryNeeds: { diet: null, avoids: ["sesame"] } },
        { userId: "u2", displayName: "Anna", dietaryNeeds: { diet: "vegetarian", avoids: [] } },
        { userId: "u3", displayName: "Leo", dietaryNeeds: { diet: null, avoids: [] } },
      ],
    });
    mocks.getDietaryNeeds.mockResolvedValue({ diet: null, avoids: ["nuts"] });
  });

  it("says that the household counts already, or the own needs in an own plan", async () => {
    const { unmount } = renderFilter();
    expect(screen.getByRole("button", { name: "Extra diet Household already applied" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Also must not contain Household already applied" })).toBeTruthy();
    unmount();
    renderFilter({}, false);
    expect(screen.getByRole("button", { name: "Extra diet Yours already applied" })).toBeTruthy();
    const sheet = await openContents();
    expect(await sheet.findByText("nuts")).toBeTruthy();
    expect(lines(sheet)).toEqual(["For Jan: nuts"]);
  });

  it("adds a diet and lists whose diet counts anyway", async () => {
    renderFilter();
    const sheet = await openDiet();
    expect(await sheet.findByText("vegetarian")).toBeTruthy();
    expect(lines(sheet)).toEqual(["For Anna: vegetarian"]);
    await userEvent.click(sheet.getByRole("option", { name: /^Vegan/ }));
    await userEvent.click(sheet.getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("button", { name: "Extra diet Vegan" })).toBeTruthy();
  });

  it("offers only contents that are not left out already, and says by whom", async () => {
    renderFilter({ diet: "vegan" });
    const sheet = await openContents();
    expect(await sheet.findByText("sesame")).toBeTruthy();
    expect(lines(sheet)).toEqual([
      "For Jan: sesame",
      "For Anna: meat, fish, crustaceans, molluscs, other animal product",
      "By Vegan: meat, fish, crustaceans, molluscs, milk, egg, honey, other animal product",
    ]);
    expect(sheet.queryByText("From animals")).toBeNull();
    expect(sheet.queryByRole("button", { name: "Sesame" })).toBeNull();
    await userEvent.click(sheet.getByRole("button", { name: "Gluten" }));
    await userEvent.click(sheet.getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("button", { name: "Also must not contain Gluten" })).toBeTruthy();
  });

  it("says when it could not load whose needs count, and tries again", async () => {
    mocks.getHousehold.mockRejectedValueOnce(new Error("offline"));
    renderFilter();
    const sheet = await openDiet();
    await userEvent.click(await sheet.findByRole("button", { name: "Try again" }));
    expect(await sheet.findByText("vegetarian")).toBeTruthy();
  });

  it("can ignore everyone's needs, and then offers what they left out", async () => {
    renderFilter();
    const sheet = await openContents();
    expect(await sheet.findByText("sesame")).toBeTruthy();
    await userEvent.click(sheet.getByRole("switch", { name: /Ignore everyone's dietary needs/ }));
    expect(lines(sheet)).toEqual([]);
    expect(sheet.getByText("This rule also picks recipes that not everyone can eat.")).toBeTruthy();
    expect(sheet.getByRole("button", { name: "Sesame" })).toBeTruthy();
    await userEvent.click(sheet.getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("button", { name: "Also must not contain Dietary needs ignored" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Extra diet None" })).toBeTruthy();
    expect(mocks.onChange).toHaveBeenLastCalledWith({ diet: null, avoids: [], ignoreDietaryNeeds: true });
  });
});
