import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddToCollectionSheet } from "./addToCollectionSheet";

const mocks = vi.hoisted(() => ({
  toastDanger: vi.fn(),
  listRecipeCollections: vi.fn(),
  addCollectionRecipe: vi.fn(),
  removeCollectionRecipe: vi.fn(),
  createCollection: vi.fn(),
  saveRecipe: vi.fn(),
  unsaveRecipe: vi.fn(),
}));

vi.mock("../../../api/collections", () => mocks);
vi.mock("../../../api/saved", () => mocks);
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<typeof import("@heroui/react")>()), toast: { danger: mocks.toastDanger, success: vi.fn() } }));

const membership = (id: string, name: string, contains: boolean) => ({ id, name, visibility: "public", recipeCount: 8, contains });

const renderSheet = (onOpenChange = vi.fn()) =>
  render(<AddToCollectionSheet recipeId="r1" isOpen onOpenChange={onOpenChange} />);

describe("add to collection sheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listRecipeCollections.mockResolvedValue([membership("c1", "Weeknight dinners", true), membership("c2", "Baking day", false)]);
    mocks.addCollectionRecipe.mockResolvedValue({});
    mocks.removeCollectionRecipe.mockResolvedValue(undefined);
    mocks.createCollection.mockResolvedValue({ id: "c3" });
  });

  it("shows the loading spinner until the collections are there", async () => {
    renderSheet();
    expect(await screen.findByRole("status", { name: "Loading" })).toBeTruthy();
    await screen.findByRole("checkbox", { name: /Weeknight dinners/ });
    expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
  });

  it("ticks the collections that hold the recipe", async () => {
    renderSheet();
    expect((await screen.findByRole("checkbox", { name: /Weeknight dinners/ }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("checkbox", { name: /Baking day/ }) as HTMLInputElement).checked).toBe(false);
    expect(mocks.listRecipeCollections).toHaveBeenCalledWith("r1");
  });

  it("adds the recipe to a collection and removes it from another", async () => {
    renderSheet();
    await userEvent.click(await screen.findByRole("checkbox", { name: /Baking day/ }));
    expect(mocks.addCollectionRecipe).toHaveBeenCalledWith("c2", "r1");
    await userEvent.click(screen.getByRole("checkbox", { name: /Weeknight dinners/ }));
    expect(mocks.removeCollectionRecipe).toHaveBeenCalledWith("c1", "r1");
  });

  it("ticks a collection at once, before the server has answered, and keeps the other rows usable", async () => {
    let finish: (value?: unknown) => void = () => {};
    mocks.addCollectionRecipe.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    renderSheet();
    const baking = (await screen.findByRole("checkbox", { name: /Baking day/ })) as HTMLInputElement;
    await userEvent.click(baking);
    expect(baking.checked).toBe(true);
    const dinners = screen.getByRole("checkbox", { name: /Weeknight dinners/ }) as HTMLInputElement;
    expect(dinners.disabled).toBe(false);
    expect(baking.disabled).toBe(false);
    await userEvent.click(dinners);
    expect(dinners.checked).toBe(false);
    expect(mocks.removeCollectionRecipe).toHaveBeenCalledWith("c1", "r1");
    finish({});
    await waitFor(() => expect(mocks.listRecipeCollections).toHaveBeenCalledTimes(3));
  });

  it("puts the tick back and shows an error toast when saving failed", async () => {
    mocks.addCollectionRecipe.mockRejectedValueOnce(new Error("offline"));
    renderSheet();
    const baking = (await screen.findByRole("checkbox", { name: /Baking day/ })) as HTMLInputElement;
    await userEvent.click(baking);
    await waitFor(() => expect(mocks.toastDanger).toHaveBeenCalled());
    expect(baking.checked).toBe(false);
    expect(mocks.listRecipeCollections).toHaveBeenCalledTimes(1);
  });

  it("creates a collection with the recipe in it", async () => {
    renderSheet();
    await userEvent.click(await screen.findByRole("button", { name: "New collection" }));
    await userEvent.type(screen.getByLabelText("Name of the new collection"), "Christmas menu");
    await userEvent.click(screen.getByRole("button", { name: "Create and add" }));
    await waitFor(() => expect(mocks.addCollectionRecipe).toHaveBeenCalledWith("c3", "r1"));
    expect(mocks.createCollection).toHaveBeenCalledWith({ name: "Christmas menu" });
  });

  it("reuses the new collection when adding the recipe to it failed and the user tries again", async () => {
    mocks.addCollectionRecipe.mockRejectedValueOnce(new Error("offline"));
    renderSheet();
    await userEvent.click(await screen.findByRole("button", { name: "New collection" }));
    await userEvent.type(screen.getByLabelText("Name of the new collection"), "Christmas menu");
    await userEvent.click(screen.getByRole("button", { name: "Create and add" }));
    await waitFor(() => expect(mocks.addCollectionRecipe).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole("button", { name: "Create and add" }));
    await waitFor(() => expect(mocks.addCollectionRecipe).toHaveBeenCalledTimes(2));
    expect(mocks.createCollection).toHaveBeenCalledTimes(1);
    expect(mocks.addCollectionRecipe).toHaveBeenLastCalledWith("c3", "r1");
  });

  it("limits the name of a new collection to what the server takes", async () => {
    renderSheet();
    await userEvent.click(await screen.findByRole("button", { name: "New collection" }));
    expect(screen.getByLabelText("Name of the new collection").getAttribute("maxlength")).toBe("80");
  });

  it("closes with Done", async () => {
    const onOpenChange = vi.fn();
    renderSheet(onOpenChange);
    await userEvent.click(await screen.findByRole("button", { name: "Done" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("has no save row and is called Add to collection without the save prop", async () => {
    renderSheet();
    await screen.findByRole("checkbox", { name: /Baking day/ });
    expect(screen.getByRole("dialog", { name: "Add to collection" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save recipe" })).toBeNull();
  });

  it("with the save prop it is the Save to sheet with a Save recipe toggle of its own above the collections", async () => {
    render(<AddToCollectionSheet recipeId="r1" save={{ saved: true, onChanged: vi.fn() }} isOpen onOpenChange={vi.fn()} />);
    await screen.findByRole("checkbox", { name: /Baking day/ });
    expect(screen.getByRole("dialog", { name: "Save to" })).toBeTruthy();
    const saveRow = screen.getByRole("button", { name: "Save recipe", description: "Saved in My recipes" });
    expect(saveRow.getAttribute("aria-pressed")).toBe("true");
    expect(saveRow.querySelector("svg")?.getAttribute("fill")).toBe("currentColor");
    // Only the collections are ticked
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });

  it("saves with a tap on the row and fills the bookmark at once", async () => {
    const onChanged = vi.fn();
    mocks.saveRecipe.mockResolvedValue(undefined);
    render(<AddToCollectionSheet recipeId="r1" save={{ saved: false, onChanged }} isOpen onOpenChange={vi.fn()} />);
    const saveRow = await screen.findByRole("button", { name: "Save recipe", description: "Shows in My recipes" });
    expect(saveRow.getAttribute("aria-pressed")).toBe("false");
    expect(saveRow.querySelector("svg")?.getAttribute("fill")).toBe("none");
    await userEvent.click(screen.getByText("Shows in My recipes"));
    expect(mocks.saveRecipe).toHaveBeenCalledWith("r1");
    expect(saveRow.getAttribute("aria-pressed")).toBe("true");
    expect(saveRow.querySelector("svg")?.getAttribute("fill")).toBe("currentColor");
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(true));
  });

  it("does not load anything while closed", () => {
    render(<AddToCollectionSheet recipeId="r1" isOpen={false} onOpenChange={vi.fn()} />);
    expect(mocks.listRecipeCollections).not.toHaveBeenCalled();
  });
});
