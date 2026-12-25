import { deletedUserId } from "@risu/shared/user";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { RecipeOrigin } from "./recipeOrigin";

const origin = { recipeId: "r9", ownerId: "u2", title: "Miso ramen", ownerName: "Leo", ownerUsername: "leo", available: true, serverKey: null };

const renderOrigin = (patch = {}) =>
  render(
    <MemoryRouter>
      <RecipeOrigin origin={{ ...origin, ...patch }} />
    </MemoryRouter>
  );

describe("recipeOrigin", () => {
  it("links to the original while it is available, and to the owner's profile", () => {
    renderOrigin();
    expect(screen.getByRole("link", { name: "Miso ramen" }).getAttribute("href")).toBe("/recipe/r9");
    expect(screen.getByRole("link", { name: "Leo" }).getAttribute("href")).toBe("/u/leo");
    expect(screen.getByText((_, element) => element?.tagName === "P" && element.textContent === "Based on Miso ramen by Leo")).toBeTruthy();
  });

  it("says the original is gone without linking to it, but still links the owner", () => {
    renderOrigin({ available: false });
    expect(screen.queryByRole("link", { name: "Miso ramen" })).toBeNull();
    expect(screen.getByRole("link", { name: "Leo" }).getAttribute("href")).toBe("/u/leo");
    expect(screen.getByText((_, element) => element?.tagName === "P" && element.textContent === "Based on Miso ramen by Leo (no longer available)")).toBeTruthy();
  });

  it("names an owner whose account is gone in the app language", async () => {
    await i18n.changeLanguage("de");
    try {
      renderOrigin({ ownerId: deletedUserId, ownerName: "Deleted user", ownerUsername: null, available: false });
      expect(screen.getByText((_, element) => element?.tagName === "P" && /von Gelöschter Nutzer/.test(element.textContent ?? ""))).toBeTruthy();
      expect(screen.queryByRole("link")).toBeNull();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("links to the original on another server, whose people have no profile here", () => {
    renderOrigin({ serverKey: "mias-key", ownerId: "", ownerUsername: null });
    expect(screen.getByRole("link", { name: "Miso ramen" }).getAttribute("href")).toBe("/communities/mias-key/recipe/r9");
    expect(screen.queryByRole("link", { name: "Leo" })).toBeNull();
    expect(screen.getByText((_, element) => element?.tagName === "P" && element.textContent === "Based on Miso ramen by Leo")).toBeTruthy();
  });
});
