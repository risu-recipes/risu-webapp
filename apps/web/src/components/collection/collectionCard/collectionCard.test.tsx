import { deletedUserId } from "@risu/shared/user";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { makeCollectionSummary } from "@/test/collectionFixtures";
import { CollectionCard } from "./collectionCard";

const renderCard = (props: Parameters<typeof CollectionCard>[0]) =>
  render(
    <MemoryRouter>
      <CollectionCard {...props} />
    </MemoryRouter>
  );

describe("collection card", () => {
  it("shows the collection's own picture, else the first recipe's, else a neutral tile", () => {
    const coverRecipe = { id: "r9", hasCover: true, coverPosition: { x: 50, y: 50 }, imageVersion: 3 };
    const { unmount } = renderCard({ collection: makeCollectionSummary({ hasCover: true, imageVersion: 5, coverRecipe }), viewerId: "u1" });
    expect(screen.getByRole("img", { name: "Weeknight dinners" }).getAttribute("src")).toBe("/api/v1/images/collections/c1/cover-thumb?v=5");
    unmount();
    const automatic = renderCard({ collection: makeCollectionSummary({ coverRecipe }), viewerId: "u1" });
    expect(screen.getByRole("img", { name: "Weeknight dinners" }).getAttribute("src")).toBe("/api/v1/images/recipes/r9/cover-thumb?v=3");
    automatic.unmount();
    renderCard({ collection: makeCollectionSummary(), viewerId: "u1" });
    expect(screen.getByRole("img", { name: "Collection without a picture" })).toBeTruthy();
  });

  it("shows an own collection with its recipe count and who can see it, without a save button", () => {
    renderCard({ collection: makeCollectionSummary({ recipeCount: 12, visibility: "public" }), viewerId: "u1", onToggleSave: vi.fn() });
    expect(screen.getByRole("link").getAttribute("href")).toBe("/collections/c1");
    expect(screen.getByText("12 recipes")).toBeTruthy();
    expect(screen.getByText("Public")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("names the owner of someone else's collection and saves it", async () => {
    const onToggleSave = vi.fn();
    const collection = makeCollectionSummary({ owner: { id: "u2", username: "leo", displayName: "Leo" }, recipeCount: 1, visibility: "public" });
    renderCard({ collection, viewerId: "u1", onToggleSave });
    expect(screen.getByText("by Leo · 1 recipe")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Save collection Weeknight dinners" }));
    expect(onToggleSave).toHaveBeenCalledWith(collection);
  });

  it("marks a household collection of a member and has no save button on it", () => {
    renderCard({ collection: makeCollectionSummary({ owner: { id: "u2", username: "leo", displayName: "Leo" }, recipeCount: 3, visibility: "household" }), viewerId: "u1", onToggleSave: vi.fn() });
    expect(screen.getByText("by Leo · 3 recipes")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Household" })).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("offers no save button to a visitor", () => {
    renderCard({ collection: makeCollectionSummary({ owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public" }) });
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("names an owner whose account is gone in the app language", async () => {
    await i18n.changeLanguage("de");
    try {
      renderCard({ collection: { id: "c9", name: "Old soups", owner: { id: deletedUserId, username: "deleted-user", displayName: "Deleted user" }, available: false, savedAt: "" }, viewerId: "u1", onToggleSave: vi.fn() });
      expect(screen.getByText(/von Gelöschter Nutzer/)).toBeTruthy();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("marks a saved collection that is gone", () => {
    renderCard({ collection: { id: "c9", name: "Old soups", owner: { id: "u2", username: "leo", displayName: "Leo" }, available: false, savedAt: "" }, viewerId: "u1", onToggleSave: vi.fn() });
    expect(screen.getByText("by Leo · No longer available")).toBeTruthy();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/collections/c9");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
