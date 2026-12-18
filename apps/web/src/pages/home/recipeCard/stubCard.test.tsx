import { deletedUserId } from "@risu/shared/user";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { i18n } from "../../../i18n/i18n";
import { StubCard } from "./stubCard";

describe("stubCard", () => {
  it("shows the title and owner of a recipe that is gone and links to its page", () => {
    render(
      <MemoryRouter>
        <StubCard stub={{ id: "s1", title: "Lentil salad", owner: { id: "u2", username: "anna", displayName: "Anna" }, available: false, savedAt: "2026-01-01T00:00:00Z", deletedAt: null }} />
      </MemoryRouter>
    );
    expect(screen.getByRole("link").getAttribute("href")).toBe("/recipe/s1");
    expect(screen.getByRole("heading", { name: "Lentil salad" })).toBeTruthy();
    expect(screen.getByText("by Anna")).toBeTruthy();
    expect(screen.getByText("No longer available")).toBeTruthy();
  });

  it("says when the recipe was deleted", () => {
    render(
      <MemoryRouter>
        <StubCard stub={{ id: "s1", title: "Lentil salad", owner: { id: "u2", username: "anna", displayName: "Anna" }, available: false, savedAt: "2026-01-01T00:00:00Z", deletedAt: "2026-02-01T00:00:00Z" }} />
      </MemoryRouter>
    );
    expect(screen.getByText("Deleted")).toBeTruthy();
    expect(screen.queryByText("No longer available")).toBeNull();
  });

  it("names an owner whose account is gone in the app language", async () => {
    await i18n.changeLanguage("de");
    try {
      render(
        <MemoryRouter>
          <StubCard stub={{ id: "s1", title: "Lentil salad", owner: { id: deletedUserId, username: "deleted-user", displayName: "Deleted user" }, available: false, savedAt: "2026-01-01T00:00:00Z", deletedAt: null }} />
        </MemoryRouter>
      );
      expect(screen.getByText("von Gelöschter Nutzer")).toBeTruthy();
    } finally {
      await i18n.changeLanguage("en");
    }
  });
});
