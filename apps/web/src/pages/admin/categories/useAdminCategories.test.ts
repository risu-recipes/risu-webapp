import type { AdminCategory } from "@risu/shared/category";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAdminCategories } from "./useAdminCategories";

const mocks = vi.hoisted(() => ({
  api: { listAdminCategories: vi.fn(), createCategory: vi.fn(), updateCategory: vi.fn(), deleteCategory: vi.fn() },
  refreshCategories: vi.fn(),
  live: { categories: 0 },
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../api/categories", () => mocks.api);
vi.mock("../../../hooks/useCategories", () => ({ refreshCategories: mocks.refreshCategories }));
vi.mock("../../../contexts/liveContext", () => ({ useLive: () => mocks.live }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const category = (id: string, name: string): AdminCategory => ({ id, name, icon: "pot", tint: "dinner", mealShare: null, recipeCount: 3, createdAt: "2026-01-01T00:00:00.000Z" });
const values = { name: "Soup", icon: "soup", tint: "snack", mealShare: 35 } as const;

describe("useAdminCategories", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.api.listAdminCategories.mockResolvedValue([category("b", "soup"), category("a", "Dinner")]);
  });

  it("loads the categories by name", async () => {
    const { result } = renderHook(() => useAdminCategories());
    await waitFor(() => expect(result.current.categories.map((c) => c.name)).toEqual(["Dinner", "soup"]));
  });

  it("creates a category, tells so and loads the list again", async () => {
    mocks.api.createCategory.mockResolvedValue(category("c", "Soup"));
    const { result } = renderHook(() => useAdminCategories());
    await waitFor(() => expect(result.current.categories).toHaveLength(2));
    await act(async () => expect(await result.current.save(undefined, values)).toBe(true));
    expect(mocks.api.createCategory).toHaveBeenCalledWith(values);
    expect(mocks.toast.success).toHaveBeenCalledWith("Category added");
    expect(mocks.refreshCategories).toHaveBeenCalled();
    await waitFor(() => expect(mocks.api.listAdminCategories).toHaveBeenCalledTimes(2));
  });

  it("edits an existing category", async () => {
    mocks.api.updateCategory.mockResolvedValue(category("a", "Soup"));
    const { result } = renderHook(() => useAdminCategories());
    await waitFor(() => expect(result.current.categories).toHaveLength(2));
    await act(async () => expect(await result.current.save(result.current.categories[0], values)).toBe(true));
    expect(mocks.api.updateCategory).toHaveBeenCalledWith("a", values);
    expect(mocks.toast.success).toHaveBeenCalledWith("Category saved");
  });

  it("tells when saving failed and does not reload", async () => {
    mocks.api.createCategory.mockRejectedValue(new Error("nope"));
    const { result } = renderHook(() => useAdminCategories());
    await waitFor(() => expect(result.current.categories).toHaveLength(2));
    await act(async () => expect(await result.current.save(undefined, values)).toBe(false));
    expect(mocks.toast.danger).toHaveBeenCalled();
    expect(mocks.refreshCategories).not.toHaveBeenCalled();
  });

  it("deletes a category", async () => {
    mocks.api.deleteCategory.mockResolvedValue({ affectedRecipes: 3 });
    const { result } = renderHook(() => useAdminCategories());
    await waitFor(() => expect(result.current.categories).toHaveLength(2));
    await act(async () => expect(await result.current.remove(result.current.categories[0])).toBe(true));
    expect(mocks.api.deleteCategory).toHaveBeenCalledWith("a");
    expect(mocks.toast.success).toHaveBeenCalledWith("Category deleted");
  });

  it("loads again when someone else changed the categories", async () => {
    const { result, rerender } = renderHook(() => useAdminCategories());
    await waitFor(() => expect(result.current.categories).toHaveLength(2));
    mocks.live.categories = 1;
    rerender();
    await waitFor(() => expect(mocks.api.listAdminCategories).toHaveBeenCalledTimes(2));
  });
});
