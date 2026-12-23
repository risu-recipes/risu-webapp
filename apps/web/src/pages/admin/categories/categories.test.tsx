import type { AdminCategory } from "@risu/shared/category";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminCategories } from "./categories";

const mocks = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
}));

vi.mock("./useAdminCategories", () => ({ useAdminCategories: () => mocks.state }));

const category = (patch: Partial<AdminCategory>): AdminCategory => ({
  id: "c1",
  name: "Dinner",
  icon: "pot",
  tint: "dinner",
  mealShare: null,
  recipeCount: 23,
  createdAt: "2026-01-01T00:00:00.000Z",
  ...patch,
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminCategories />
    </MemoryRouter>
  );

describe("admin categories", () => {
  beforeEach(() => {
    mocks.state = {
      categories: [category({}), category({ id: "c2", name: "Soup", icon: "soup", recipeCount: 1 })],
      isLoading: false,
      error: undefined,
      retry: vi.fn(),
      isPending: false,
      save: vi.fn().mockResolvedValue(true),
      remove: vi.fn().mockResolvedValue(true),
    };
  });

  it("lists the categories with their recipe counts", () => {
    renderPage();
    expect(screen.getByRole("option", { name: /Dinner/ })).toBeTruthy();
    expect(screen.getByText("23 recipes")).toBeTruthy();
    expect(screen.getByText("1 recipe")).toBeTruthy();
  });

  it("shows the share of the day after the count, emphasised, and explains it under the list", () => {
    mocks.state.categories = [category({ mealShare: 35 }), category({ id: "c2", name: "Soup", icon: "soup", recipeCount: 1 })];
    renderPage();
    const row = screen.getByRole("option", { name: /Dinner/ });
    expect(row.textContent).toContain("23 recipes · 35% of the day");
    expect(within(row).getByText("35% of the day").className).toContain("hint-emphasis");
    expect(screen.getByText("1 recipe")).toBeTruthy();
    expect(screen.getByText("The share of the day decides how many servings the nutrition card suggests. Recipes in no category with a share count as a main meal, 35%.")).toBeTruthy();
  });

  it("shows each category icon on its tinted tile, with an edit pencil", () => {
    renderPage();
    const row = screen.getByRole("option", { name: /Dinner/ });
    expect(row.querySelector(".tint-tile")?.getAttribute("data-tint")).toBe("dinner");
    expect(within(row).getByRole("img", { name: "Edit Dinner" })).toBeTruthy();
  });

  it("offers to try again when loading failed", () => {
    mocks.state.error = new Error("offline");
    renderPage();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("creates a category in the sheet", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New category" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Name/ }), "  Snacks ");
    await userEvent.click(within(dialog).getByRole("radio", { name: "Fruit" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(mocks.state.save).toHaveBeenCalledWith(undefined, { name: "Snacks", icon: "fruit", tint: "breakfast", mealShare: null });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("edits a category and keeps the sheet open when saving fails", async () => {
    (mocks.state.save as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    renderPage();
    await userEvent.click(screen.getByRole("option", { name: /Soup/ }));
    const dialog = await screen.findByRole("dialog");
    expect((within(dialog).getByRole("textbox", { name: /Name/ }) as HTMLInputElement).value).toBe("Soup");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(mocks.state.save).toHaveBeenCalledWith(expect.objectContaining({ id: "c2" }), { name: "Soup", icon: "soup", tint: "dinner", mealShare: null });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("keeps a category without a colour without one, and lets a colour be taken away", async () => {
    mocks.state.categories = [category({ tint: null }), category({ id: "c2", name: "Soup", icon: "soup" })];
    renderPage();
    await userEvent.click(screen.getByRole("option", { name: /Dinner/ }));
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Colour · No colour")).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(mocks.state.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: "c1" }), expect.objectContaining({ tint: null }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await userEvent.click(screen.getByRole("option", { name: /Soup/ }));
    dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("option", { name: "No colour" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(mocks.state.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: "c2" }), expect.objectContaining({ tint: null }));
  });

  it("sets, changes and clears the share of the day in the Nutrition section", async () => {
    mocks.state.categories = [category({ mealShare: 35 }), category({ id: "c2", name: "Soup", icon: "soup", recipeCount: 1 })];
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New category" }));
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Nutrition")).toBeTruthy();
    expect(within(dialog).getByText(/Leave it empty for categories that are not a meal, like Quick & Easy\./)).toBeTruthy();
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Name/ }), "Morgens");
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Share of the day" }), "25");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(mocks.state.save).toHaveBeenLastCalledWith(undefined, expect.objectContaining({ name: "Morgens", mealShare: 25 }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await userEvent.click(screen.getByRole("option", { name: /Dinner/ }));
    dialog = await screen.findByRole("dialog");
    const field = within(dialog).getByRole("textbox", { name: "Share of the day" }) as HTMLInputElement;
    expect(field.value).toBe("35");
    await userEvent.clear(field);
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(mocks.state.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: "c1" }), expect.objectContaining({ mealShare: null }));
  });

  it("keeps the share of the day between 1 and 100", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("option", { name: /Soup/ }));
    const dialog = await screen.findByRole("dialog");
    const field = within(dialog).getByRole("textbox", { name: "Share of the day" }) as HTMLInputElement;
    await userEvent.type(field, "250");
    await userEvent.tab();
    expect(field.value).toBe("100");
    await userEvent.clear(field);
    await userEvent.type(field, "0");
    await userEvent.tab();
    expect(field.value).toBe("1");
  });

  it("does not save without a name", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New category" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(mocks.state.save).not.toHaveBeenCalled();
  });

  it("asks before deleting and names how many recipes lose the category", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("option", { name: /Dinner/ }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByText("Delete “Dinner”?")).toBeTruthy();
    expect(within(confirm).getByText("23 recipes use it. It will be removed from them; the recipes stay.")).toBeTruthy();
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.state.remove).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" })));
  });

  it("says when no recipe uses the category", async () => {
    mocks.state.categories = [category({ recipeCount: 0 })];
    renderPage();
    await userEvent.click(screen.getByRole("option", { name: /Dinner/ }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("No recipe uses it.")).toBeTruthy();
  });
});
