import { deletedUserId } from "@risu/shared/user";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../../i18n/i18n";
import { UnavailableRecipe } from "./unavailableRecipe";

const mocks = vi.hoisted(() => ({ state: {} as Record<string, unknown>, ask: vi.fn(), remove: vi.fn(), deletedRecipeIds: null as string[] | null }));

vi.mock("./useSavedEntry", () => ({ useSavedEntry: () => ({ ...mocks.state, ask: mocks.ask, remove: mocks.remove }) }));
vi.mock("../../../contexts/liveContext", () => ({ useLive: () => ({ deletedRecipeIds: mocks.deletedRecipeIds }) }));

const entry = { recipeId: "r1", title: "Lentil salad", owner: { id: "u2", displayName: "Anna" }, available: false, savedAt: "", requestedAt: null, deletedAt: null as string | null, askable: true };

const renderPage = (state: Record<string, unknown>) => {
  mocks.state = { entry, isLoading: false, isPending: false, hasAsked: false, ...state };
  render(
    <MemoryRouter>
      <UnavailableRecipe id="r1" />
    </MemoryRouter>
  );
};

describe("unavailableRecipe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deletedRecipeIds = null;
  });

  it("asks the owner to make the recipe public again", async () => {
    renderPage({});
    expect(screen.getByRole("heading", { name: "This recipe is no longer available" })).toBeTruthy();
    expect(screen.getByText("Lentil salad by Anna")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Ask Anna to make it public again" }));
    expect(mocks.ask).toHaveBeenCalled();
  });

  it("shows the request as sent after asking", () => {
    renderPage({ hasAsked: true });
    expect(screen.getByRole("button", { name: "Request sent" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByRole("button", { name: /Ask Anna/ })).toBeNull();
    expect(screen.getByText(/Anna gets a notification/)).toBeTruthy();
  });

  it("removes the recipe from the saved ones", async () => {
    renderPage({});
    await userEvent.click(screen.getByRole("button", { name: "Remove from saved" }));
    expect(mocks.remove).toHaveBeenCalled();
  });

  it("says the recipe was deleted and only offers to remove it", async () => {
    renderPage({ entry: { ...entry, deletedAt: "2026-12-01T00:00:00Z", askable: false } });
    expect(screen.getByRole("heading", { name: "This recipe was deleted" })).toBeTruthy();
    expect(screen.getByText("Anna deleted it, so it cannot come back. You can remove it from your saved recipes.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Ask/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Remove from saved" }));
    expect(mocks.remove).toHaveBeenCalled();
  });

  it("only offers to remove it when its owner's account is gone", () => {
    renderPage({ entry: { ...entry, askable: false, owner: { id: deletedUserId, displayName: "Deleted user" } } });
    expect(screen.queryByRole("button", { name: /Ask/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove from saved" })).toBeTruthy();
  });

  it("does not offer to ask when the recipe is only hidden for now (its owner is suspended)", () => {
    renderPage({ entry: { ...entry, askable: false } });
    expect(screen.queryByRole("button", { name: /Ask/ })).toBeNull();
    expect(screen.getByText("It is not available right now. It shows up again when it is.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove from saved" })).toBeTruthy();
  });

  it("offers to try again, and does not say deleted, when the saved list could not be loaded", async () => {
    const retry = vi.fn();
    renderPage({ entry: null, error: new Error("down"), retry });
    expect(screen.queryByRole("heading", { name: "This recipe was deleted" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
  });

  it("names an owner whose account is gone in the app language", async () => {
    await i18n.changeLanguage("de");
    try {
      renderPage({ entry: { ...entry, owner: { id: deletedUserId, displayName: "Deleted user" } } });
      expect(screen.getByText("Lentil salad von Gelöschter Nutzer")).toBeTruthy();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("says not available for a recipe the viewer never saved: it may be deleted or not shared with them", () => {
    renderPage({ entry: null });
    expect(screen.getByRole("heading", { name: "This recipe is not available" })).toBeTruthy();
    expect(screen.getByText("It was deleted or is not shared with you.")).toBeTruthy();
  });

  it("says deleted when this device heard that it was deleted", () => {
    mocks.deletedRecipeIds = ["r0", "r1"];
    renderPage({ entry: null });
    expect(screen.getByRole("heading", { name: "This recipe was deleted" })).toBeTruthy();
  });
});
