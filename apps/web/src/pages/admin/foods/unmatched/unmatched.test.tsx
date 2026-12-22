import type { FoodNameEntry, UnmatchedFoodNames } from "@risu/shared/foods/foodApi";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetFoodIndexCache } from "../../../../hooks/useFoodIndex";
import { renderWithProviders } from "../../../../test/renderWithProviders";
import { Unmatched } from "./unmatched";

const mocks = vi.hoisted(() => ({
  getUnmatchedFoodNames: vi.fn(),
  addFoodSpelling: vi.fn(),
  ignoreFoodName: vi.fn(),
  unignoreFoodName: vi.fn(),
  getFoodNames: vi.fn(),
  toast: Object.assign(vi.fn(() => "t1"), { close: vi.fn(), success: vi.fn(), danger: vi.fn() }),
}));

vi.mock("../../../../api/foods", () => mocks);
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const unmatched = (): UnmatchedFoodNames => ({
  items: [
    { name: "spring onoin", recipes: 4, language: "en", suggestion: { id: "spring-onion", name: "spring onion" } },
    { name: "Zzyzx paste", recipes: 2, language: "de", suggestion: null },
  ],
  ignored: ["water"],
});

const entry = (id: string, en: string, de: string): FoodNameEntry => ({
  id,
  names: { en: { name: en, plural: en, spellings: [] }, de: { name: de, plural: de, spellings: [] } },
  parent: null,
  image: null,
  aisle: "pantry",
  uses: 3,
});

const open = async (name: RegExp) => {
  fireEvent.click(await screen.findByRole("button", { name }));
};

describe("not matched yet", () => {
  beforeEach(() => {
    resetFoodIndexCache();
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getUnmatchedFoodNames.mockResolvedValue(unmatched());
    mocks.addFoodSpelling.mockResolvedValue({});
    mocks.ignoreFoodName.mockResolvedValue(undefined);
    mocks.unignoreFoodName.mockResolvedValue(undefined);
    mocks.getFoodNames.mockResolvedValue({ foods: [entry("tomato-paste", "tomato paste", "Tomatenmark"), entry("spring-onion", "spring onion", "Frühlingszwiebel")], ambiguous: {}, hints: {} });
  });

  it("lists the names with their recipe counts and says what stays private", async () => {
    renderWithProviders(<Unmatched />);
    expect(await screen.findByRole("button", { name: /spring onoin.*4 recipes/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Zzyzx paste.*2 recipes/ })).toBeTruthy();
    expect(screen.getByText("Ingredient names in recipes on this server that match no food, most common first.")).toBeTruthy();
    expect(screen.getByText("Names from private recipes show up only once at least 3 people use them. Recipe titles are never shown.")).toBeTruthy();
  });

  it("adds a name as a spelling of the suggested food, in the name's language", async () => {
    renderWithProviders(<Unmatched />);
    await open(/spring onoin/);
    expect(screen.getByText("spring onion", { selector: "strong" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add spelling" }));
    await waitFor(() => expect(mocks.addFoodSpelling).toHaveBeenCalledWith("spring-onion", "en", "spring onoin"));
    expect(mocks.toast.success).toHaveBeenCalledWith("“spring onoin” is now a spelling of spring onion");
    await waitFor(() => expect(screen.queryByRole("button", { name: /spring onoin/ })).toBeNull());
  });

  it("opens a new food with the name and its language", async () => {
    renderWithProviders(<Unmatched />);
    await open(/Zzyzx paste/);
    expect(screen.getByText("No similar food.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "New food" }).getAttribute("href")).toBe("/admin/foods/new?name=Zzyzx+paste&language=de");
  });

  it("offers only a new food or ignoring for a name too long to be a spelling", async () => {
    const long = `Zzyzx ${"very ".repeat(25)}long paste`;
    mocks.getUnmatchedFoodNames.mockResolvedValue({ items: [{ name: long, recipes: 1, language: "en", suggestion: { id: "tomato-paste", name: "tomato paste" } }], ignored: [] });
    renderWithProviders(<Unmatched />);
    await open(/Zzyzx very/);
    expect(screen.getByText("Too long for a spelling (at most 100 characters). It can become a new food with a shorter name.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add spelling" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Choose food…" })).toBeNull();
    expect(screen.getByRole("link", { name: "New food" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ignore" })).toBeTruthy();
  });

  it("chooses a food for a name without a suggestion", async () => {
    renderWithProviders(<Unmatched />);
    await open(/Zzyzx paste/);
    fireEvent.click(screen.getByRole("button", { name: "Choose food…" }));
    fireEvent.change(await screen.findByRole("searchbox", { name: "Search foods" }), { target: { value: "tomato" } });
    fireEvent.click(await screen.findByRole("option", { name: /tomato paste/ }));
    await waitFor(() => expect(mocks.addFoodSpelling).toHaveBeenCalledWith("tomato-paste", "de", "Zzyzx paste"));
  });

  it("ignores a name and brings it back", async () => {
    mocks.getUnmatchedFoodNames.mockResolvedValueOnce(unmatched()).mockResolvedValue({ ...unmatched(), ignored: ["water"] });
    renderWithProviders(<Unmatched />);
    await open(/Zzyzx paste/);
    fireEvent.click(screen.getByRole("button", { name: "Ignore" }));
    await waitFor(() => expect(mocks.ignoreFoodName).toHaveBeenCalledWith("Zzyzx paste"));
    expect(await screen.findByRole("button", { name: "Ignored (2)" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Zzyzx paste.*recipes/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Ignored (2)" }));
    const ignored = screen.getByRole("list", { name: "Ignored (2)" });
    expect(within(ignored).getByText("water")).toBeTruthy();
    fireEvent.click(within(ignored).getByRole("button", { name: "Bring back Zzyzx paste" }));
    await waitFor(() => expect(mocks.unignoreFoodName).toHaveBeenCalledWith("Zzyzx paste"));
    // Loaded again for its recipe count
    await waitFor(() => expect(mocks.getUnmatchedFoodNames).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("button", { name: /Zzyzx paste.*2 recipes/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ignored (1)" })).toBeTruthy();
  });

  it("says when every name matches a food", async () => {
    mocks.getUnmatchedFoodNames.mockResolvedValue({ items: [], ignored: [] });
    renderWithProviders(<Unmatched />);
    expect(await screen.findByText("Every ingredient name matches a food.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Ignored/ })).toBeNull();
  });
});
