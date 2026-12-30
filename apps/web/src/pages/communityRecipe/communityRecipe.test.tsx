import { theMealDbKey } from "@risu/shared/source";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeCommunityRecipe } from "@/test/communityFixtures";
import { makeView } from "@/test/mealPlanFixtures";
import { makeCategory } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { CommunityCook } from "./communityCook";
import { CommunityRecipeRoute } from "./communityRecipe";

const mocks = vi.hoisted(() => ({
  getCommunityRecipe: vi.fn(),
  copyCommunityRecipe: vi.fn(),
  reportCommunityRecipe: vi.fn(),
  getMealPlan: vi.fn(),
  addEntry: vi.fn(),
  listCooked: vi.fn(),
  logCookedElsewhere: vi.fn(),
}));

vi.mock("@/api/communities", () => mocks);
vi.mock("@/api/mealPlan", () => mocks);
vi.mock("@/api/cooked", () => mocks);
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1" }, isLoading: false }) }));
vi.mock("@/hooks/useUnitSystem", () => ({ useUnitSystem: () => "original" }));
vi.mock("@/hooks/useCategories", () => {
  const categories = [makeCategory({ id: "c1", name: "Dinner" })];
  return { useCategories: () => categories };
});
vi.mock("@/hooks/useCommunities", () => ({ useCommunities: () => [{ id: "c1", name: "Family", servers: [{ key: "mias-key", name: "Mia's kitchen" }] }] }));

const route = "/communities/mias-key/recipe/m1";
const renderPage = () =>
  renderWithProviders(<CommunityRecipeRoute />, { route, path: "/communities/:key/recipe/:id", otherRoutes: { "/communities/:key/recipe/:id/cook": "Cook page", "/recipe/copy": "My copy", "/discover": "Discover page" } });

describe("a recipe of another server", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getCommunityRecipe.mockResolvedValue(makeCommunityRecipe({ categoryIds: ["c1"], otherCategories: ["Noodles"], coverUrl: "/api/v1/cover" }));
    mocks.copyCommunityRecipe.mockResolvedValue({ id: "copy" });
    mocks.reportCommunityRecipe.mockResolvedValue(undefined);
  });

  it("shows who made it on which server, its stars and categories, and nothing to rate or to put on a list", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Miso ramen" })).toBeTruthy();
    expect(mocks.getCommunityRecipe).toHaveBeenCalledWith("mias-key", "m1");
    expect(screen.getByText((_, element) => element?.tagName === "SPAN" && element.textContent === "by Tom on Mia's kitchen")).toBeTruthy();
    expect(screen.getByText("★ 4.8")).toBeTruthy();
    expect(screen.getByText("Dinner")).toBeTruthy();
    expect(screen.getByText("Noodles")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Miso ramen" }).getAttribute("src")).toBe("/api/v1/cover");
    expect(screen.queryByText("Your rating")).toBeNull();
    expect(screen.queryByRole("button", { name: /shopping list/i })).toBeNull();
  });

  it("credits a source with a link to its page, and offers no report", async () => {
    const originalUrl = "https://www.themealdb.com/meal/1";
    mocks.getCommunityRecipe.mockResolvedValue(makeCommunityRecipe({ server: { key: theMealDbKey, name: "TheMealDB" }, ownerName: "TheMealDB", originalUrl, sources: [{ name: "TheMealDB", url: originalUrl }, { name: "cook.example.net", url: "https://cook.example.net/" }] }));
    renderPage();
    const credit = await screen.findByRole("link", { name: "TheMealDB" });
    expect(credit.getAttribute("href")).toBe(originalUrl);
    expect(credit.closest("p")!.textContent).toBe("from TheMealDB");
    expect(screen.getByRole("link", { name: "cook.example.net" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    expect(await screen.findByRole("option", { name: /Save a copy/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Report recipe" })).toBeNull();
  });

  it("names the person who wrote a recipe of a source", async () => {
    mocks.getCommunityRecipe.mockResolvedValue(makeCommunityRecipe({ server: { key: "source.a", name: "Risu Kitchen" }, ownerName: "Lena" }));
    renderPage();
    expect((await screen.findByText("Risu Kitchen")).closest("p")!.textContent).toBe("by Lena from Risu Kitchen");
  });

  it("warns of what does not suit the viewer", async () => {
    mocks.getCommunityRecipe.mockResolvedValue(makeCommunityRecipe({ unsuitable: ["egg", "gluten"] }));
    renderPage();
    expect((await screen.findByText("Egg, gluten")).parentElement!.textContent).toBe("Does not suit you:Egg, gluten");
  });

  it("saves one copy and leads to it", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Save a copy of Miso ramen" }));
    expect(mocks.copyCommunityRecipe).toHaveBeenCalledExactlyOnceWith("mias-key", "m1");
    await userEvent.click(await screen.findByRole("button", { name: "Open your copy of Miso ramen" }));
    expect(await screen.findByText("My copy")).toBeTruthy();
    expect(mocks.copyCommunityRecipe).toHaveBeenCalledOnce();
  });

  it("opens the copy the viewer has, and saves another one only from the sheet", async () => {
    mocks.getCommunityRecipe.mockResolvedValue(makeCommunityRecipe({ myCopyId: "copy" }));
    renderPage();
    expect(await screen.findByRole("button", { name: "Open your copy of Miso ramen" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("option", { name: /Save another copy/ }));
    expect(mocks.copyCommunityRecipe).toHaveBeenCalledExactlyOnceWith("mias-key", "m1");
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("option", { name: "Open your copy" }));
    expect(await screen.findByText("My copy")).toBeTruthy();
  });

  it("sends a report to its server and says who gets to know what", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("option", { name: "Report recipe" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Report recipe" }));
    expect(sheet.getByText(/The admins of Mia's kitchen get your report/)).toBeTruthy();
    await userEvent.click(sheet.getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(mocks.reportCommunityRecipe).toHaveBeenCalledWith("mias-key", "m1", { reason: "spam", note: undefined }));
  });

  it("opens cooking mode", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Start cooking" }));
    expect(await screen.findByText("Cook page")).toBeTruthy();
  });

  it("names the server that does not answer and tries again", async () => {
    mocks.getCommunityRecipe.mockRejectedValueOnce(new ApiRequestError(502, "server_unreachable", "x"));
    renderPage();
    expect(await screen.findByRole("heading", { name: "Mia's kitchen does not answer" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Miso ramen" })).toBeTruthy();
  });

  it.each([
    [404, "not_found", "This recipe is no longer available"],
    [409, "community_unknown", "This recipe is no longer available"],
    [502, "server_needs_update", "One of the two servers needs an update"],
  ] as const)("explains a %i %s", async (status, code, title) => {
    mocks.getCommunityRecipe.mockRejectedValue(new ApiRequestError(status, code, "x"));
    renderPage();
    expect(await screen.findByRole("heading", { name: title })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open Discover" }).getAttribute("href")).toBe("/discover");
  });

  it("plans it with its server", async () => {
    mocks.getMealPlan.mockResolvedValue(makeView([]));
    mocks.addEntry.mockResolvedValue({});
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add to meal plan" }));
    await userEvent.click(await screen.findByRole("radio", { name: "Dinner" }));
    await userEvent.click(screen.getByRole("button", { name: "Add to plan" }));
    expect(mocks.addEntry).toHaveBeenCalledWith(expect.objectContaining({ slotId: "dinner", recipeId: "m1", serverKey: "mias-key" }));
  });

  describe("cooked to the end", () => {
    const cookIt = async () => {
      renderWithProviders(<CommunityCook />, { route: `${route}/cook`, path: "/communities/:key/recipe/:id/cook", otherRoutes: { "/communities/:key/recipe/:id": "Recipe page", "/recipe/copy": "My copy" } });
      await screen.findByRole("heading", { name: "Miso ramen" });
      for (let next = screen.queryByRole("button", { name: /^(Next step|Finish)$/ }); next; next = screen.queryByRole("button", { name: /^(Next step|Finish)$/ })) await userEvent.click(next);
    };

    it("offers to save a copy, and to open it after that", async () => {
      await cookIt();
      expect(screen.getByText("Liked it? It is not in your recipes yet.")).toBeTruthy();
      await userEvent.click(screen.getByRole("button", { name: "Save a copy" }));
      expect(mocks.copyCommunityRecipe).toHaveBeenCalledExactlyOnceWith("mias-key", "m1");
      expect(screen.queryByText(/not in your recipes yet/)).toBeNull();
      await userEvent.click(await screen.findByRole("button", { name: "Open your copy" }));
      expect(await screen.findByText("My copy")).toBeTruthy();
    });

    it("counts as cooked without a copy", async () => {
      mocks.logCookedElsewhere.mockResolvedValue({ id: "c1" });
      await cookIt();
      await userEvent.click(screen.getByRole("button", { name: "Cooked it" }));
      expect(mocks.logCookedElsewhere).toHaveBeenCalledExactlyOnceWith({ serverKey: "mias-key", recipeId: "m1" });
      expect(await screen.findByText("Recipe page")).toBeTruthy();
      expect(mocks.listCooked).not.toHaveBeenCalled();
    });
  });
});
