import type { CookingHistory, CookingHistoryEntry } from "@risu/shared/recipe";
import { deletedUserId } from "@risu/shared/user";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { makeCommunitySummary } from "@/test/communityFixtures";
import { CookingHistory as CookingHistoryPage } from "./cookingHistory";

const mocks = vi.hoisted(() => ({ getCookingHistory: vi.fn(), household: null as object | null }));

vi.mock("@/api/cooked", () => ({ getCookingHistory: mocks.getCookingHistory }));
vi.mock("@/hooks/useHousehold", () => ({ useHousehold: () => ({ household: mocks.household }) }));
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [] }));

const now = new Date();
const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
const at = (day: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), day, hour, 0);

const entry = (id: string, title: string, when: Date, overrides: Partial<CookingHistoryEntry> = {}): CookingHistoryEntry => ({
  id,
  title,
  cookedAt: when.toISOString(),
  cook: { userId: "u1", name: "Ada", username: "ada", own: true },
  recipe: { id: `r-${title}`, title, hasCover: false, imageVersion: 0, categoryIds: [], owner: { id: "u1", username: "ada", displayName: "Ada" } } as unknown as CookingHistoryEntry["recipe"],
  ...overrides,
});

const history = (items: CookingHistoryEntry[], scope: CookingHistory["scope"] = "me"): CookingHistory => ({
  scope,
  items,
  totals: { meals: items.length, recipes: new Set(items.map((item) => item.title)).size },
});

function Where() {
  return <span data-testid="where">{useLocation().search}</span>;
}

const renderPage = (search = "") =>
  render(
    <MemoryRouter initialEntries={[`/settings/cooking-history${search}`]}>
      <CookingHistoryPage />
      <Where />
    </MemoryRouter>
  );

describe("cooking history page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.household = null;
  });

  it("lists the month by day with a summary and asks for the month in the device zone", async () => {
    mocks.getCookingHistory.mockResolvedValue(history([entry("a", "Pho", at(1, 12)), entry("b", "Pho", at(1, 8)), entry("c", "Ramen", at(1, 7))]));
    renderPage();
    expect(await screen.findByText("3 meals · 2 recipes")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Ramen/ }).getAttribute("href")).toBe("/recipe/r-Ramen");
    const [from, to, scope] = mocks.getCookingHistory.mock.calls[0] as [string, string, string];
    expect(new Date(from).getTime()).toBe(new Date(now.getFullYear(), now.getMonth(), 1).getTime());
    expect(new Date(to).getTime()).toBe(new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime());
    expect(scope).toBe("me");
  });

  it("goes back to the settings when it was opened from a link", async () => {
    mocks.getCookingHistory.mockResolvedValue(history([]));
    render(
      <MemoryRouter initialEntries={["/settings/cooking-history"]}>
        <Routes>
          <Route path="/settings/cooking-history" element={<CookingHistoryPage />} />
          <Route path="/settings" element={<p>The settings</p>} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole("button", { name: "Back" }));
    expect(await screen.findByText("The settings")).toBeTruthy();
  });

  it("says so when the month is empty, and offers no month ahead", async () => {
    mocks.getCookingHistory.mockResolvedValue(history([]));
    renderPage();
    expect(await screen.findByText("No cooking this month")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Next month" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows the household chips only for people in a household and keeps the choice in the address", async () => {
    mocks.getCookingHistory.mockResolvedValue(history([entry("a", "Pho", at(1, 12))]));
    const view = renderPage();
    await screen.findByText("1 meal · 1 recipe");
    expect(screen.queryByRole("radio", { name: "Household" })).toBeNull();
    view.unmount();

    mocks.household = { id: "h" };
    mocks.getCookingHistory.mockResolvedValue(history([entry("a", "Pho", at(1, 12), { cook: { userId: "u2", name: "Mia", username: "mia", own: false } })], "household"));
    renderPage();
    fireEvent.click(await screen.findByRole("radio", { name: "Household" }));
    expect(await screen.findByText("Cooked by Mia")).toBeTruthy();
    expect(screen.getByTestId("where").textContent).toBe("?scope=household");
    expect(mocks.getCookingHistory.mock.lastCall?.[2]).toBe("household");
  });

  it("shows the owner of a recipe in just me only when it is someone else's", async () => {
    mocks.getCookingHistory.mockResolvedValue(
      history([entry("a", "Pho", at(1, 12)), entry("b", "Cake", at(1, 8), { recipe: { id: "r-b", title: "Cake", hasCover: false, imageVersion: 0, categoryIds: [], owner: { id: "u9", username: "mia", displayName: "Mia" } } as unknown as CookingHistoryEntry["recipe"] })])
    );
    renderPage();
    expect(await screen.findByText("By Mia")).toBeTruthy();
    expect(screen.queryByText("By Ada")).toBeNull();
  });

  it("names the owner in the app language when their account was deleted", async () => {
    const owner = { id: deletedUserId, username: "deleted-user", displayName: "Deleted user" };
    mocks.getCookingHistory.mockResolvedValue(history([entry("a", "Cake", at(1, 8), { recipe: { id: "r-a", title: "Cake", hasCover: false, imageVersion: 0, categoryIds: [], owner } as unknown as CookingHistoryEntry["recipe"] })]));
    await i18n.changeLanguage("de");
    try {
      renderPage();
      expect(await screen.findByText(/Gelöschter Nutzer/)).toBeTruthy();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("switches to the calendar with dots and lists the picked day", async () => {
    const today = now.getDate();
    mocks.getCookingHistory.mockResolvedValue(history([entry("a", "Pho", at(1, 12)), entry("b", "Ramen", at(1, 8)), entry("c", "Soup", at(1, 7)), entry("d", "Tea", at(1, 6)), entry("e", "Cake", at(1, 5))]));
    renderPage("?view=calendar");
    const grid = await screen.findByRole("group", { name: "Days of the month" });
    const first = within(grid).getByRole("button", { name: /5 meals cooked/ });
    expect(first.querySelectorAll(".slot-dot")).toHaveLength(3);
    // Today is selected by default, and is empty unless it is the first
    if (today !== 1) expect(screen.getByText("Nothing cooked on this day.")).toBeTruthy();
    fireEvent.click(first);
    expect(await screen.findByRole("link", { name: /Cake/ })).toBeTruthy();
    expect(first.getAttribute("aria-pressed")).toBe("true");
  });

  it("goes back a month, keeps it in the address and returns with the month title", async () => {
    mocks.getCookingHistory.mockResolvedValue(history([]));
    renderPage();
    await screen.findByText("No cooking this month");
    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toMatch(/^\?month=\d{4}-\d{2}$/));
    expect(screen.getByTestId("where").textContent).not.toContain(thisMonth);
    fireEvent.click(screen.getByRole("button", { name: /go to this month/ }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe(""));
  });

  it("offers to try again when loading fails", async () => {
    mocks.getCookingHistory.mockRejectedValueOnce(new Error("no")).mockResolvedValue(history([entry("a", "Pho", at(1, 12))]));
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("1 meal · 1 recipe")).toBeTruthy();
  });

  it("leads to a recipe from elsewhere on its server's page and names the server", async () => {
    mocks.getCookingHistory.mockResolvedValue(history([entry("a", "Miso ramen", at(1, 12), { recipe: makeCommunitySummary({ id: "m1", title: "Miso ramen", server: { key: "mias-key", name: "Mia's kitchen" } }) })]));
    renderPage();
    const link = await screen.findByRole("link", { name: /Miso ramen/ });
    expect(link.getAttribute("href")).toBe("/communities/mias-key/recipe/m1");
    expect(link.textContent).toContain("Mia's kitchen");
  });

  it("shows a recipe from elsewhere that is gone by its name, without a link", async () => {
    mocks.getCookingHistory.mockResolvedValue(history([entry("a", "Beef pie", at(1, 12), { recipe: null })]));
    renderPage();
    expect(await screen.findByText("Beef pie")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Beef pie/ })).toBeNull();
  });
});
