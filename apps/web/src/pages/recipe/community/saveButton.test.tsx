import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRecipe } from "../../../test/recipeFixtures";
import { SaveButton } from "./saveButton";

const mocks = vi.hoisted(() => ({ saveRecipe: vi.fn(), unsaveRecipe: vi.fn(), copyRecipe: vi.fn() }));

vi.mock("../../../api/saved", () => mocks);
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: { success: vi.fn(), danger: vi.fn() } }));

const renderButton = (saved: boolean, onChanged = vi.fn()) => {
  render(
    <MemoryRouter>
      <SaveButton recipe={makeRecipe({ id: "r1", saved })} onChanged={onChanged} />
    </MemoryRouter>
  );
  return onChanged;
};

describe("saveButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveRecipe.mockResolvedValue({});
    mocks.unsaveRecipe.mockResolvedValue(undefined);
  });

  it("saves the recipe", async () => {
    const onChanged = renderButton(false);
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.saveRecipe).toHaveBeenCalledWith("r1");
    expect(onChanged).toHaveBeenCalled();
  });

  it("shows a saved recipe as pressed and unsaves it", async () => {
    renderButton(true);
    const button = screen.getByRole("button", { name: "Remove from saved" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(button);
    expect(mocks.unsaveRecipe).toHaveBeenCalledWith("r1");
  });
});
