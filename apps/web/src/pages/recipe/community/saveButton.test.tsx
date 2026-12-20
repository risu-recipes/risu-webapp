import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRecipe } from "../../../test/recipeFixtures";
import { SaveButton } from "./saveButton";

const mocks = vi.hoisted(() => ({ saveRecipe: vi.fn(), unsaveRecipe: vi.fn(), listRecipeCollections: vi.fn() }));

vi.mock("../../../api/saved", () => mocks);
vi.mock("../../../api/collections", () => mocks);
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
    mocks.listRecipeCollections.mockResolvedValue([{ id: "c1", name: "Soups", visibility: "household", recipeCount: 5, contains: false }]);
  });

  it("opens the Save to sheet instead of saving at once", async () => {
    renderButton(false);
    await userEvent.click(screen.getByRole("button", { name: "Save to" }));
    expect(await screen.findByRole("checkbox", { name: /Soups/ })).toBeTruthy();
    expect((screen.getByRole("checkbox", { name: /Save recipe/ }) as HTMLInputElement).checked).toBe(false);
    expect(mocks.saveRecipe).not.toHaveBeenCalled();
  });

  it("saves the recipe from the first row of the sheet", async () => {
    const onChanged = renderButton(false);
    await userEvent.click(screen.getByRole("button", { name: "Save to" }));
    await userEvent.click(await screen.findByRole("checkbox", { name: /Save recipe/ }));
    expect(mocks.saveRecipe).toHaveBeenCalledWith("r1");
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it("shows a saved recipe ticked and unsaves it", async () => {
    renderButton(true);
    await userEvent.click(screen.getByRole("button", { name: "Save to" }));
    const row = (await screen.findByRole("checkbox", { name: /Save recipe/ })) as HTMLInputElement;
    expect(row.checked).toBe(true);
    await userEvent.click(row);
    expect(mocks.unsaveRecipe).toHaveBeenCalledWith("r1");
  });

  it("puts the tick back when saving failed", async () => {
    mocks.saveRecipe.mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderButton(false);
    await userEvent.click(screen.getByRole("button", { name: "Save to" }));
    const row = (await screen.findByRole("checkbox", { name: /Save recipe/ })) as HTMLInputElement;
    await userEvent.click(row);
    await waitFor(() => expect(row.checked).toBe(false));
  });
});
