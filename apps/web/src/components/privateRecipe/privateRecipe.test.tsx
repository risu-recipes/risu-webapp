import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { PrivateRecipe } from "./privateRecipe";

vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ user: null }) }));

describe("privateRecipe", () => {
  it("leads a visitor to the login and back to the recipe", () => {
    render(
      <MemoryRouter initialEntries={["/recipe/r1"]}>
        <PrivateRecipe />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe("/login?returnTo=%2Frecipe%2Fr1");
  });
});
