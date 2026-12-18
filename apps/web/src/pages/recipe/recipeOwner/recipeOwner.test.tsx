import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { RecipeOwner } from "./recipeOwner";

const renderOwner = (id: string, username: string, displayName: string) =>
  render(
    <MemoryRouter>
      <RecipeOwner owner={{ id, username, displayName }} />
    </MemoryRouter>
  );

describe("recipe owner", () => {
  it("links the name to the profile by username", () => {
    renderOwner("u2", "anna", "Anna");
    expect(screen.getByRole("link", { name: /by Anna/ }).getAttribute("href")).toBe("/u/anna");
  });

  it("does not link the placeholder of deleted accounts", () => {
    renderOwner("deleted-user", "deleted-user", "Deleted user");
    expect(screen.getByText("by Deleted user")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
