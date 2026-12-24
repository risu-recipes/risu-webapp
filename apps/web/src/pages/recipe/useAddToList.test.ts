import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHookWithProviders } from "@/test/renderWithProviders";
import { useAddToList } from "./useAddToList";

const mocks = vi.hoisted(() => ({ addRecipe: vi.fn(), toast: { success: vi.fn() } }));

vi.mock("@/contexts/shoppingListContext", () => ({ useShoppingList: () => ({ addRecipe: mocks.addRecipe }) }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

describe("useAddToList", () => {
  beforeEach(() => vi.clearAllMocks());

  it("adds the recipe and leads to the list", async () => {
    let answer: (isAdded: boolean) => void = () => {};
    mocks.addRecipe.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result, router } = renderHookWithProviders(() => useAddToList("r1"), { otherRoutes: { "/shopping-list": "The list" } });
    act(() => void result.current.add(2, ["i1"]));
    expect(result.current.isAdding).toBe(true);
    expect(mocks.addRecipe).toHaveBeenCalledWith("r1", 2, ["i1"]);
    await act(async () => answer(true));
    expect(result.current.isAdding).toBe(false);
    const [message, { actionProps }] = mocks.toast.success.mock.calls[0]!;
    expect(message).toBe("Added to shopping list");
    await act(async () => actionProps.onPress());
    expect(router.state.location.pathname).toBe("/shopping-list");
  });

  it("does not say so when it could not be saved", async () => {
    mocks.addRecipe.mockResolvedValue(false);
    const { result } = renderHookWithProviders(() => useAddToList("r1"));
    await act(() => result.current.add(1));
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });
});
