import type { AdminFoodPage, AdminFoodSummary } from "@risu/shared/foods/foodApi";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { renderWithProviders } from "@/test/renderWithProviders";
import { Foods } from "./foods";

const mocks = vi.hoisted(() => ({ listAdminFoods: vi.fn(), getUnmatchedFoodNameCount: vi.fn() }));

vi.mock("@/api/foods", () => ({ listAdminFoods: mocks.listAdminFoods, getUnmatchedFoodNameCount: mocks.getUnmatchedFoodNameCount }));

const food = (overrides: Partial<AdminFoodSummary>): AdminFoodSummary => ({
  id: "onion",
  names: { en: { name: "onion" }, de: { name: "Zwiebel" } },
  aisle: "produce",
  contains: [],
  status: "builtIn",
  deleted: false,
  ...overrides,
});

const page = (items: AdminFoodSummary[], total = items.length): AdminFoodPage => ({ items, total, page: 1, pageSize: 50, counts: { all: 812, own: 2, changed: 5, deleted: 1, unchecked: 4 } });

const renderFoods = (route = "/admin/foods") => renderWithProviders(<Foods />, { route });

describe("foods", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getUnmatchedFoodNameCount.mockResolvedValue({ count: 14 });
    mocks.listAdminFoods.mockResolvedValue(
      page([food({}), food({ id: "zzyzx-paste", names: { en: { name: "Zzyzx paste" }, de: { name: "Zzyzx paste" } }, aisle: "pantry", status: "own" }), food({ id: "kale", names: { en: { name: "kale" }, de: { name: "Grünkohl" } }, status: "changed" })], 3)
    );
  });

  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("lists the foods with their names, own and changed chips, and links each to its page", async () => {
    renderFoods();
    const onion = await screen.findByRole("option", { name: /onion/ });
    // The English name says enough in an English app
    expect(onion.textContent).toBe("onion");
    expect(onion.getAttribute("href")).toBe("/admin/foods/onion");
    expect(screen.getByRole("option", { name: /Zzyzx paste/ }).textContent).toContain("Own");
    expect(screen.getByRole("option", { name: /kale/ }).textContent).toContain("Changed");
    expect(screen.getByText("3 foods")).toBeTruthy();
    expect(mocks.listAdminFoods).toHaveBeenCalledWith({ q: undefined, filter: undefined, language: "en", page: 1, pageSize: 50 });
  });

  it("shows the German name first in a German app", async () => {
    await i18n.changeLanguage("de");
    renderFoods();
    const kale = await screen.findByRole("option", { name: /Grünkohl/ });
    expect(kale.textContent?.indexOf("Grünkohl")).toBeLessThan(kale.textContent?.indexOf("kale") ?? 0);
    expect(mocks.listAdminFoods).toHaveBeenCalledWith(expect.objectContaining({ language: "de" }));
  });

  it("says the other name a search found a food by, and shows the English name of one not translated", async () => {
    mocks.listAdminFoods.mockResolvedValue(page([food({ alsoKnownAs: "Bolle" }), food({ id: "ajvar", names: { en: { name: "Ajvar" } } })]));
    await i18n.changeLanguage("de");
    renderFoods("/admin/foods?q=bolle");
    expect((await screen.findByRole("option", { name: /Zwiebel/ })).textContent).toBe("ZwiebelBolle");
    expect(screen.getByRole("option", { name: "Ajvar" }).textContent).toBe("Ajvar");
  });

  it("counts each filter and the names that match no food, and links to them", async () => {
    renderFoods();
    expect(await screen.findByRole("radio", { name: "All 812" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Own 2" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Changed 5" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Deleted 1" })).toBeTruthy();
    const unmatched = screen.getByRole("option", { name: /Not matched yet · 14 names/ });
    expect(unmatched.getAttribute("href")).toBe("/admin/foods/unmatched");
    expect(unmatched.textContent).toContain("Ingredient names that match no food");
    expect(screen.getByRole("radio", { name: "Not checked 4" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add food" }).getAttribute("href")).toBe("/admin/foods/new");
    // The count of unmatched names loads once per visit, not again with another filter
    fireEvent.click(screen.getByRole("radio", { name: "Own 2" }));
    await waitFor(() => expect(mocks.listAdminFoods).toHaveBeenCalledWith(expect.objectContaining({ filter: "own" })));
    expect(mocks.getUnmatchedFoodNameCount).toHaveBeenCalledTimes(1);
  });

  it("shows the foods nobody has checked, or that there are none left", async () => {
    const { router } = renderFoods();
    fireEvent.click(await screen.findByRole("radio", { name: "Not checked 4" }));
    await waitFor(() => expect(mocks.listAdminFoods).toHaveBeenLastCalledWith(expect.objectContaining({ filter: "unchecked" })));
    expect(router.state.location.search).toBe("?filter=unchecked");
    cleanup();
    mocks.listAdminFoods.mockResolvedValue(page([]));
    renderFoods("/admin/foods?filter=unchecked");
    expect(await screen.findByText("Every food is checked")).toBeTruthy();
  });

  it("still shows the list when the names without a food cannot be counted", async () => {
    mocks.getUnmatchedFoodNameCount.mockRejectedValue(new Error("offline"));
    renderFoods();
    expect(await screen.findByRole("option", { name: /onion/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Not matched yet/ })).toBeNull();
  });

  it("counts the filters in German too", async () => {
    await i18n.changeLanguage("de");
    renderFoods();
    expect(await screen.findByRole("radio", { name: "Alle 812" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Gelöscht 1" })).toBeTruthy();
  });

  it("filters, keeping the filter in the address", async () => {
    const { router } = renderFoods();
    fireEvent.click(await screen.findByRole("radio", { name: "Deleted 1" }));
    await waitFor(() => expect(mocks.listAdminFoods).toHaveBeenLastCalledWith(expect.objectContaining({ filter: "deleted", page: 1 })));
    expect(router.state.location.search).toBe("?filter=deleted");
  });

  it("searches once typing pauses, and closes the keyboard when the list is dragged", async () => {
    const { router } = renderFoods();
    const search = await screen.findByRole("searchbox", { name: "Search foods" });
    fireEvent.change(search, { target: { value: "zwie" } });
    // Address and request follow after the pause
    expect((search as HTMLInputElement).value).toBe("zwie");
    expect(router.state.location.search).toBe("");
    await waitFor(() => expect(mocks.listAdminFoods).toHaveBeenLastCalledWith(expect.objectContaining({ q: "zwie" })));
    expect(router.state.location.search).toBe("?q=zwie");
    search.focus();
    fireEvent.touchMove(await screen.findByRole("option", { name: /onion/ }));
    expect(document.activeElement).not.toBe(search);
  });

  it("starts from the address and pages", async () => {
    mocks.listAdminFoods.mockResolvedValue({ ...page([food({})], 120), page: 2 });
    const { router } = renderFoods("/admin/foods?q=on&filter=own&page=2");
    await screen.findByRole("option", { name: /onion/ });
    expect(mocks.listAdminFoods).toHaveBeenCalledWith({ q: "on", filter: "own", language: "en", page: 2, pageSize: 50 });
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() => expect(router.state.location.search).toBe("?q=on&filter=own&page=3"));
  });

  it("says when nothing matches the search or the filter", async () => {
    mocks.listAdminFoods.mockResolvedValue(page([]));
    renderFoods("/admin/foods?filter=own");
    expect(await screen.findByText("No foods of your own yet")).toBeTruthy();
  });
});
