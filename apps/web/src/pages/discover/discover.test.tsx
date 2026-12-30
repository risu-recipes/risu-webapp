import type { PublicUser } from "@risu/shared/user";
import { theMealDbKey } from "@risu/shared/source";
import { deletedUserId } from "@risu/shared/user";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { makeCollectionSummary } from "@/test/collectionFixtures";
import { makeCommunitySummary } from "@/test/communityFixtures";
import { makeCategory, makeOverview } from "@/test/recipeFixtures";
import { Discover } from "./discover";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  listDiscover: vi.fn(),
  listPublicCollections: vi.fn(),
  listRecipeCollections: vi.fn(),
  saveRecipe: vi.fn(),
  unsaveRecipe: vi.fn(),
  communities: [] as unknown[],
  sources: [] as unknown[],
  copyCommunityRecipe: vi.fn(),
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [makeCategory({ id: "c1", name: "Dinner" })] }));
vi.mock("@/hooks/useCommunities", () => ({ useCommunities: () => mocks.communities }));
vi.mock("@/hooks/useSources", () => ({ useSources: () => mocks.sources }));
vi.mock("@/api/communities", () => ({ copyCommunityRecipe: mocks.copyCommunityRecipe }));
vi.mock("@/api/discover", () => ({ listDiscover: mocks.listDiscover }));
vi.mock("@/api/collections", () => ({ listPublicCollections: mocks.listPublicCollections, listRecipeCollections: mocks.listRecipeCollections, saveCollection: vi.fn(), unsaveCollection: vi.fn() }));
vi.mock("@/api/saved", () => ({ saveRecipe: mocks.saveRecipe, unsaveRecipe: mocks.unsaveRecipe }));

const curry = makeOverview({ id: "r1", title: "Green curry", visibility: "public", owner: { id: "u2", username: "anna", displayName: "Anna" }, community: { average: 4.6, count: 23, mine: null } });
const own = makeOverview({ id: "r2", title: "My soup", owner: { id: "u1", username: "jan", displayName: "Jan" } });
const page = (items: unknown[], total = items.length) => ({ items, total, page: 1, pageSize: 24 });

const Where: React.FC = () => {
  const { pathname, search } = useLocation();
  return (
    <>
      <p>{pathname}</p>
      <output>{search}</output>
    </>
  );
};

const renderDiscover = (url = "/discover") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Discover />
      <Where />
    </MemoryRouter>
  );

describe("discover", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.user = { id: "u1" };
    mocks.communities = [];
    mocks.sources = [];
    mocks.listDiscover.mockResolvedValue(page([curry, own]));
    mocks.listPublicCollections.mockResolvedValue(page([makeCollectionSummary({ id: "c7", name: "Summer salads", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", recipeCount: 7 })]));
    mocks.saveRecipe.mockResolvedValue(undefined);
  });

  it("lists public recipes with owner and community rating, best rated first", async () => {
    renderDiscover();
    expect(await screen.findByText("Green curry")).toBeTruthy();
    expect(screen.getByText("by Anna")).toBeTruthy();
    expect(screen.getByText("★ 4.6")).toBeTruthy();
    expect(screen.getByText("(23)")).toBeTruthy();
    expect(mocks.listDiscover).toHaveBeenCalledWith(expect.objectContaining({ sort: "rating", page: 1 }), expect.anything());
    expect(screen.getByText("2 recipes · best rated first")).toBeTruthy();
  });

  it("names an owner whose account is gone in the app language", async () => {
    mocks.listDiscover.mockResolvedValue(page([makeOverview({ id: "r3", title: "Old stew", owner: { id: deletedUserId, username: "deleted-user", displayName: "Deleted user" } })]));
    await i18n.changeLanguage("de");
    try {
      renderDiscover();
      expect(await screen.findByText("von Gelöschter Nutzer")).toBeTruthy();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("searches by relevance once typing pauses", async () => {
    renderDiscover();
    await screen.findByText("Green curry");
    await userEvent.type(screen.getByRole("searchbox", { name: "Search" }), "curry");
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ q: "curry", sort: "relevance" }), expect.anything()));
    await waitFor(() => expect(screen.getByText("?q=curry")).toBeTruthy());
    expect(await screen.findByText("2 recipes · best match first")).toBeTruthy();
  });

  it("takes no more search text than the server does, so a long pasted text is searched instead of failing", async () => {
    renderDiscover();
    await screen.findByText("Green curry");
    const field = screen.getByRole("searchbox", { name: "Search" });
    await userEvent.click(field);
    await userEvent.paste(`curry ${"x".repeat(200)}`);
    expect((field as HTMLInputElement).value).toHaveLength(100);
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ q: `curry ${"x".repeat(94)}` }), expect.anything()));
  });

  it("keeps another sort in the address, and Reset goes back to the rating", async () => {
    renderDiscover();
    await screen.findByText("Green curry");
    await userEvent.click(screen.getByRole("button", { name: "Filter and sort" }));
    const sheet = within(await screen.findByRole("dialog"));
    expect((sheet.getByRole("radio", { name: "Top rated" })).getAttribute("aria-checked")).toBe("true");
    await userEvent.click(sheet.getByRole("radio", { name: "Newest" }));
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "newest" }), expect.anything()));
    const address = () => document.querySelector("output")?.textContent;
    expect(address()).toBe("?sort=newest");
    await userEvent.click(sheet.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "rating" }), expect.anything()));
    expect(address()).toBe("");
  });

  it("shows the recipes as a list with the facts and the bookmark, and remembers the change to cards", async () => {
    const { unmount } = renderDiscover();
    await screen.findByText("Green curry");
    const row = screen.getByRole("link", { name: /Green curry/ });
    expect(row.getAttribute("href")).toBe("/recipe/r1");
    expect(row.textContent).toContain("by Anna");
    expect(row.textContent).toContain("★ 4.6");
    expect(screen.getByRole("button", { name: "Save Green curry to" })).toBeTruthy();
    expect(mocks.listDiscover).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Show as cards" }));
    unmount();
    renderDiscover();
    expect(await screen.findByRole("button", { name: "Show as list" })).toBeTruthy();
  });

  it("filters by a category chip and by language in the sheet", async () => {
    renderDiscover();
    await screen.findByText("Green curry");
    await userEvent.click(screen.getByRole("radio", { name: "Dinner" }));
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ category: "c1" }), expect.anything()));

    await userEvent.click(screen.getByRole("button", { name: "Filter and sort" }));
    await userEvent.click(await screen.findByRole("radio", { name: "Deutsch" }));
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ category: "c1", language: "de" }), expect.anything()));
  });

  it("filters by time and difficulty in the sheet, and clears both when nothing is left", async () => {
    renderDiscover();
    await screen.findByText("Green curry");
    await userEvent.click(screen.getByRole("button", { name: "Filter and sort" }));
    const sheet = within(await screen.findByRole("dialog"));
    await userEvent.click(sheet.getByRole("radio", { name: "Under 30 min" }));
    mocks.listDiscover.mockResolvedValue(page([]));
    await userEvent.click(sheet.getByRole("radio", { name: "Hard" }));
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ totalTimeUnder: 1800, difficulty: "hard" }), expect.anything()));
    const address = () => document.querySelector("output")?.textContent;
    expect(address()).toBe("?time=30&difficulty=hard");
    await userEvent.click(sheet.getByRole("button", { name: "Done" }));
    expect(await screen.findByText("No recipes match these filters")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filter and sort (active)" })).toBeTruthy();
    mocks.listDiscover.mockResolvedValue(page([curry]));
    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByText("Green curry")).toBeTruthy();
    expect(address()).toBe("");
    expect(screen.getByRole("button", { name: "Filter and sort" })).toBeTruthy();
  });

  it("sorts by the quickest first", async () => {
    renderDiscover("/discover?sort=totalTime");
    expect(await screen.findByText("2 recipes · quickest first")).toBeTruthy();
    expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "totalTime" }), expect.anything());
  });

  it("opens the Save to sheet from the bookmark of someone else's recipe, and keeps it filled after saving there", async () => {
    mocks.listRecipeCollections.mockResolvedValue([]);
    renderDiscover();
    const bookmark = await screen.findByRole("button", { name: "Save Green curry to" });
    expect(bookmark.getAttribute("aria-haspopup")).toBe("dialog");
    expect(bookmark.querySelector("svg")?.getAttribute("class")).not.toContain("fill-current");
    await userEvent.click(bookmark);
    const sheet = await screen.findByRole("dialog", { name: "Save to" });
    expect(mocks.saveRecipe).not.toHaveBeenCalled();
    await userEvent.click(within(sheet).getByRole("button", { name: "Save recipe" }));
    expect(mocks.saveRecipe).toHaveBeenCalledWith("r1");
    await userEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Save to" })).toBeNull());
    expect(screen.getByRole("button", { name: "Save Green curry to" }).querySelector("svg")?.getAttribute("class")).toContain("fill-current");
    expect(screen.queryByRole("button", { name: /My soup/ })).toBeNull();
  });

  it("marks household recipes of the household and offers no save button on them", async () => {
    const shared = makeOverview({ id: "r4", title: "Sunday roast", visibility: "household", owner: { id: "u2", username: "anna", displayName: "Anna" } });
    mocks.listDiscover.mockResolvedValue(page([curry, shared]));
    renderDiscover();
    expect(await screen.findByText("Sunday roast")).toBeTruthy();
    expect(screen.getAllByRole("img", { name: "Household" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Save Sunday roast to" })).toBeNull();
    expect(screen.getByRole("button", { name: "Save Green curry to" })).toBeTruthy();
  });

  it("switches to public collections with the first chip", async () => {
    renderDiscover();
    await userEvent.click(await screen.findByRole("button", { name: "Public collections" }));
    expect(await screen.findByText("Summer salads")).toBeTruthy();
    expect(screen.getByText("?view=collections")).toBeTruthy();
    expect(screen.getByText("by Leo · 7 recipes")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save collection Summer salads" })).toBeTruthy();
    // And back with the same chip, as on the recipe list
    await userEvent.click(screen.getByRole("button", { name: "Public collections" }));
    expect(await screen.findByText("Green curry")).toBeTruthy();
  });

  it("opens \"What can I cook?\" with everyone's recipes included, only for someone signed in", async () => {
    const { unmount } = renderDiscover();
    expect((await screen.findByRole("link", { name: "What can I cook?" })).getAttribute("href")).toBe("/what-can-i-cook?from=everyone");
    unmount();
    mocks.user = null;
    renderDiscover();
    expect(await screen.findByRole("button", { name: "Public collections" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "What can I cook?" })).toBeNull();
  });

  it("says so when the search finds nothing, and clears it", async () => {
    mocks.listDiscover.mockResolvedValue(page([]));
    renderDiscover("/discover?q=lasagne");
    expect(await screen.findByRole("heading", { name: "No recipes match \"lasagne\"" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("heading", { name: "Nothing to discover yet" })).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveProperty("value", "");
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("goes back from public collections to all recipes with the All chip", async () => {
    renderDiscover("/discover?view=collections");
    await screen.findByText("Summer salads");
    await userEvent.click(screen.getByRole("radio", { name: "All" }));
    expect(await screen.findByText("Green curry")).toBeTruthy();
    expect(screen.queryByText("Summer salads")).toBeNull();
  });

  it("searches public collections by name on the server, and says so when none match", async () => {
    mocks.listPublicCollections.mockResolvedValue(page([]));
    renderDiscover("/discover?view=collections&q=soup");
    expect(await screen.findByRole("heading", { name: /soup/ })).toBeTruthy();
    expect(mocks.listPublicCollections).toHaveBeenCalledWith(expect.objectContaining({ q: "soup", page: 1 }), expect.anything());
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("is the start page of a visitor: app name, log in, no save buttons", async () => {
    mocks.user = null;
    renderDiscover();
    expect(await screen.findByText("Green curry")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe("/login");
    expect(screen.queryByRole("button", { name: /^Save .* to$/ })).toBeNull();
  });

  it("explains an empty instance", async () => {
    mocks.listDiscover.mockResolvedValue(page([]));
    renderDiscover();
    expect(await screen.findByRole("heading", { name: "Nothing to discover yet" })).toBeTruthy();
  });

  it("opens the copy the viewer already has of a recipe of another server", async () => {
    mocks.listDiscover.mockResolvedValue(page([makeCommunitySummary({ myCopyId: "mine" })]));
    renderDiscover();
    await userEvent.click(await screen.findByRole("button", { name: "Open your copy of Miso ramen" }));
    expect(mocks.copyCommunityRecipe).not.toHaveBeenCalled();
    expect(await screen.findByText("/recipe/mine")).toBeTruthy();
  });

  it("lists recipes of other servers with the name of the server, and saves a copy once", async () => {
    mocks.listDiscover.mockResolvedValue(page([curry, makeCommunitySummary({ coverThumbUrl: "/api/v1/communities/servers/mias-key/recipes/m1/images/cover-thumb?v=1" })]));
    mocks.copyCommunityRecipe.mockResolvedValue({ id: "copy" });
    renderDiscover();
    const link = await screen.findByRole("link", { name: /Miso ramen/ });
    expect(mocks.listDiscover).toHaveBeenCalledWith(expect.objectContaining({ from: "everywhere" }), expect.anything());
    expect(link.getAttribute("href")).toBe("/communities/mias-key/recipe/m1");
    expect(screen.getByText("Mia's kitchen")).toBeTruthy();
    expect(screen.getByText("★ 4.8")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Miso ramen" }).getAttribute("src")).toContain("/communities/servers/mias-key/recipes/m1/images/cover-thumb");
    await userEvent.click(screen.getByRole("button", { name: "Save a copy of Miso ramen" }));
    expect(mocks.copyCommunityRecipe).toHaveBeenCalledWith("mias-key", "m1");
    await userEvent.click(await screen.findByRole("button", { name: "Open your copy of Miso ramen" }));
    expect(mocks.copyCommunityRecipe).toHaveBeenCalledOnce();
    expect(await screen.findByText("/recipe/copy")).toBeTruthy();
  });

  it("shows a recipe of a source without a time, and only those when chosen", async () => {
    mocks.sources = [{ key: theMealDbKey, name: "TheMealDB" }];
    mocks.listDiscover.mockResolvedValue(page([makeCommunitySummary({ title: "Beef pie", server: { key: theMealDbKey, name: "TheMealDB" }, stars: { average: null, count: 0 }, totalTime: 0 })]));
    renderDiscover();
    const link = await screen.findByRole("link", { name: /Beef pie/ });
    expect(link.textContent).toBe("Beef pieTheMealDB");
    await userEvent.click(screen.getByRole("button", { name: "Filter and sort" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("radio", { name: "TheMealDB" }));
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ from: theMealDbKey }), expect.anything()));
  });

  it("does not ask where recipes come from while this server has no community or source", async () => {
    renderDiscover();
    await screen.findByText("Green curry");
    await userEvent.click(screen.getByRole("button", { name: "Filter and sort" }));
    expect(within(await screen.findByRole("dialog")).queryByText("From")).toBeNull();
  });

  it("shows only the recipes of one community, and all again after a reset", async () => {
    mocks.communities = [{ id: "c1", name: "Family kitchen", servers: [] }];
    renderDiscover();
    await screen.findByText("Green curry");
    await userEvent.click(screen.getByRole("button", { name: "Filter and sort" }));
    const sheet = within(await screen.findByRole("dialog"));
    expect(sheet.getByRole("radio", { name: "Everywhere" }).getAttribute("aria-checked")).toBe("true");
    await userEvent.click(sheet.getByRole("radio", { name: "Family kitchen" }));
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ from: "c1" }), expect.anything()));
    expect(document.querySelector("output")?.textContent).toBe("?from=c1");
    await userEvent.click(sheet.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(mocks.listDiscover).toHaveBeenLastCalledWith(expect.objectContaining({ from: "everywhere" }), expect.anything()));
  });
});
