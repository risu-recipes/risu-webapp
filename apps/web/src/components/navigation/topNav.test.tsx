import { branding } from "@risu/shared/branding";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { TopNav } from "./topNav";

vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ userLoggedIn: true, isLoading: false }) }));
vi.mock("../../hooks/useUnreadNotifications", () => ({ useUnreadNotifications: () => 0 }));
vi.mock("../../contexts/shoppingListContext", () => ({ useShoppingList: () => ({ list: null }) }));

describe("top nav", () => {
  it("names the home link after the app, also where its label is hidden, and keeps the logo decorative", () => {
    render(
      <MemoryRouter>
        <TopNav />
      </MemoryRouter>
    );
    const home = screen.getByRole("link", { name: branding.name });
    expect(home.getAttribute("href")).toBe("/");
    // The CSS hides the text label at some widths, which jsdom does not apply, so the name must not depend on it
    expect(home.getAttribute("aria-label")).toBe(branding.name);
    expect(home.querySelector("img")?.getAttribute("alt")).toBe("");
  });

  it("keeps Recipes highlighted on Discover, which has no item of its own", () => {
    render(
      <MemoryRouter initialEntries={["/discover"]}>
        <TopNav />
      </MemoryRouter>
    );
    const recipes = screen.getByRole("link", { name: "Recipes" });
    expect(recipes.classList.contains("active")).toBe(true);
    expect(recipes.getAttribute("aria-current")).toBeNull();
  });
});
