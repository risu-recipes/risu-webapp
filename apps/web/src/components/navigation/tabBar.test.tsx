import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TabBar } from "./tabBar";

const mocks = vi.hoisted(() => ({ auth: { userLoggedIn: false, isLoading: false }, unread: 0 }));

vi.mock("../../contexts/authContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("../../hooks/useUnreadNotifications", () => ({ useUnreadNotifications: () => mocks.unread }));
vi.mock("../../contexts/shoppingListContext", () => ({ useShoppingList: () => ({ list: null }) }));

const renderBar = (path = "/") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <TabBar />
    </MemoryRouter>
  );

describe("tab bar", () => {
  beforeEach(() => {
    mocks.auth = { userLoggedIn: false, isLoading: false };
    mocks.unread = 0;
  });

  it("has only Discover and Settings for visitors, and no add button", () => {
    renderBar();
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(["Discover", "Settings"]);
    expect(screen.getByRole("link", { name: "Discover" }).getAttribute("href")).toBe("/discover");
    expect(screen.queryByRole("link", { name: "Add recipe" })).toBeNull();
  });

  it("has every tab and the add button for a signed-in user", () => {
    mocks.auth = { userLoggedIn: true, isLoading: false };
    renderBar();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("aria-label") ?? link.textContent)).toEqual([
      "Recipes",
      "Plan",
      "Add recipe",
      "Shopping",
      "Settings",
    ]);
    expect(screen.getByRole("link", { name: "Add recipe" }).getAttribute("href")).toBe("/add-recipe");
  });

  it("keeps Recipes highlighted on Discover, which is reached from it, without calling it the current page", () => {
    mocks.auth = { userLoggedIn: true, isLoading: false };
    renderBar("/discover");
    const recipes = screen.getByRole("link", { name: "Recipes" });
    expect(recipes.classList.contains("active")).toBe(true);
    expect(recipes.getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Plan" }).classList.contains("active")).toBe(false);
  });

  it("highlights only the tab of the page you are on", () => {
    mocks.auth = { userLoggedIn: true, isLoading: false };
    renderBar("/meal-plan");
    expect(screen.getByRole("link", { name: "Plan" }).classList.contains("active")).toBe(true);
    expect(screen.getByRole("link", { name: "Plan" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Recipes" }).classList.contains("active")).toBe(false);
  });

  it("highlights Discover itself for visitors, who have it as a tab", () => {
    renderBar("/discover");
    expect(screen.getByRole("link", { name: "Discover" }).getAttribute("aria-current")).toBe("page");
  });

  it("names the unread notifications on the Settings tab", () => {
    mocks.auth = { userLoggedIn: true, isLoading: false };
    mocks.unread = 2;
    renderBar();
    expect(screen.getByRole("link", { name: "Settings, 2 unread" }).textContent).toContain("2");
  });

  it("keeps the plain Settings name without unread notifications", () => {
    mocks.auth = { userLoggedIn: true, isLoading: false };
    renderBar();
    expect(screen.getByRole("link", { name: "Settings" })).toBeTruthy();
  });

  it("shows the full bar while the session is still read", () => {
    mocks.auth = { userLoggedIn: false, isLoading: true };
    renderBar();
    expect(screen.getByRole("link", { name: "Recipes" })).toBeTruthy();
  });
});
