import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "@/test/renderWithProviders";
import { AddRecipeMenu } from "./addRecipeMenu";

describe("add recipe menu", () => {
  it.each([
    ["Manually", "/add-recipe"],
    ["Import from link", "/add-recipe?import"],
    ["Import with AI", "/add-recipe/ai"],
  ])("leads with %s to %s and closes", async (name, address) => {
    const { router } = renderWithProviders(<AddRecipeMenu trigger={(open) => <button type="button" onClick={open}>Add</button>} />);
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Add recipe" }));
    await userEvent.click(sheet.getByRole("option", { name: new RegExp(`^${name}`) }));
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(address);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
