import type { PublicUser } from "@risu/shared/user";
import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOverview } from "../../../test/recipeFixtures";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { MoreLikeThis } from "./moreLikeThis";

const mocks = vi.hoisted(() => ({ user: null as Partial<PublicUser> | null, getSimilarRecipes: vi.fn() }));

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../../../api/cook", () => ({ getSimilarRecipes: mocks.getSimilarRecipes }));
vi.mock("../../../api/categories", () => ({ listCategories: () => Promise.resolve([]) }));

const leo = { id: "u2", username: "leo", displayName: "Leo" };
const matches = [
  { recipe: makeOverview({ id: "r2", title: "Miso ramen", prepTime: 900, cookingTime: 600, owner: leo }), shares: ["miso"] },
  { recipe: makeOverview({ id: "r3", title: "Noodle soup", owner: { ...leo, id: "u1" } }), shares: [] },
];

/** Reports the elements as on screen when `show` is called */
function stubObserver() {
  const callbacks: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      callbacks.push(callback);
    }

    observe() {}
    disconnect() {}
  });
  return (isIntersecting: boolean) => act(() => callbacks.forEach((callback) => callback([{ isIntersecting }])));
}

describe("more like this", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user = { id: "u1" };
    mocks.getSimilarRecipes.mockResolvedValue({ picked: [], matches });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("loads only when it comes near the screen", async () => {
    const show = stubObserver();
    renderWithProviders(<MoreLikeThis recipeId="r1" />);
    show(false);
    expect(mocks.getSimilarRecipes).not.toHaveBeenCalled();
    show(true);
    expect(await screen.findByText("Miso ramen")).toBeTruthy();
    expect(mocks.getSimilarRecipes).toHaveBeenCalledTimes(1);
  });

  it("shows the recipes with their time and whose they are, and leads to all of them", async () => {
    renderWithProviders(<MoreLikeThis recipeId="r1" />);
    const row = await screen.findByRole("region", { name: "More like this" });
    expect(within(row).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Miso ramen25 min · by Leo", "Noodle soup"]);
    expect(within(row).getByRole("link", { name: "See all" }).getAttribute("href")).toBe("/what-can-i-cook/results?start=recipes&recipes=r1&from=everyone");
  });

  it("has no \"See all\" for a visitor, whose results page needs an account", async () => {
    mocks.user = null;
    renderWithProviders(<MoreLikeThis recipeId="r1" />);
    expect(await screen.findByText("Miso ramen")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "See all" })).toBeNull();
  });

  it("shows nothing when nothing is similar or loading failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getSimilarRecipes.mockResolvedValueOnce({ picked: [], matches: [] });
    const { container, unmount } = renderWithProviders(<MoreLikeThis recipeId="r1" />);
    await waitFor(() => expect(mocks.getSimilarRecipes).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(container.textContent).toBe("");
    unmount();
    mocks.getSimilarRecipes.mockRejectedValueOnce(new Error("offline"));
    const failed = renderWithProviders(<MoreLikeThis recipeId="r1" />);
    await waitFor(() => expect(mocks.getSimilarRecipes).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(failed.container.textContent).toBe("");
  });
});
