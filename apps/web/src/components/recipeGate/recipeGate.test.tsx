import type { RecipeError } from "../../hooks/useRecipe";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRecipe } from "../../test/recipeFixtures";
import { RecipeGate } from "./recipeGate";

const mocks = vi.hoisted(() => ({
  state: { recipe: null as unknown, isLoading: false, error: null as RecipeError | null },
  retry: vi.fn(),
  reload: vi.fn(),
}));

vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../../hooks/useRecipe", () => ({ useRecipe: () => ({ ...mocks.state, retry: mocks.retry, reload: mocks.reload }) }));

const renderGate = (props: { loading?: React.ReactNode; notFound?: React.ReactNode } = {}) =>
  render(
    <MemoryRouter>
      <RecipeGate id="r1" {...props}>
        {(recipe, { reload }) => <button type="button" onClick={reload}>{recipe.title}</button>}
      </RecipeGate>
    </MemoryRouter>
  );

describe("recipeGate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state = { recipe: null, isLoading: false, error: null };
  });

  it("shows the page spinner while loading, or the given loading element", () => {
    mocks.state.isLoading = true;
    const { unmount } = renderGate();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    unmount();
    renderGate({ loading: <p>Skeleton</p> });
    expect(screen.getByText("Skeleton")).toBeTruthy();
  });

  it("shows the not-found page, or the given element", () => {
    mocks.state.error = "not-found";
    const { unmount } = renderGate();
    expect(screen.getByRole("heading", { name: /not found|does not exist|nothing here/i })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Log in" })).toBeNull();
    unmount();
    renderGate({ notFound: <p>Gone</p> });
    expect(screen.getByText("Gone")).toBeTruthy();
  });

  it("tells a private recipe", () => {
    mocks.state.error = "private";
    renderGate({ notFound: <p>Gone</p> });
    expect(screen.queryByText("Gone")).toBeNull();
    expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
  });

  it("offers to try again when loading failed", async () => {
    mocks.state.error = "failed";
    renderGate();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(mocks.retry).toHaveBeenCalledOnce();
  });

  it("gives the loaded recipe and a reload to its children", async () => {
    mocks.state.recipe = makeRecipe({ id: "r1", title: "Curry" });
    renderGate();
    await userEvent.click(screen.getByRole("button", { name: "Curry" }));
    expect(mocks.reload).toHaveBeenCalledOnce();
  });
});
