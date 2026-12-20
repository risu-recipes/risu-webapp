import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRecipeSaved } from "./useRecipeSaved";

const mocks = vi.hoisted(() => ({ saveRecipe: vi.fn(), unsaveRecipe: vi.fn(), toastDanger: vi.fn() }));

vi.mock("../api/saved", () => mocks);
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: { success: vi.fn(), danger: mocks.toastDanger } }));

describe("useRecipeSaved", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.saveRecipe.mockResolvedValue({});
    mocks.unsaveRecipe.mockResolvedValue(undefined);
  });

  it("saves an unsaved recipe, shows it saved and tells the page", async () => {
    const onChanged = vi.fn();
    const { result } = renderHook(() => useRecipeSaved("r1", false, onChanged));
    await act(() => result.current.toggle());
    expect(mocks.saveRecipe).toHaveBeenCalledWith("r1");
    expect(result.current.isSaved).toBe(true);
    expect(onChanged).toHaveBeenCalledWith(true);
  });

  it("unsaves a saved recipe", async () => {
    const { result } = renderHook(() => useRecipeSaved("r1", true, vi.fn()));
    await act(() => result.current.toggle());
    expect(mocks.unsaveRecipe).toHaveBeenCalledWith("r1");
    expect(result.current.isSaved).toBe(false);
  });

  it("tells the new state when it unsaves", async () => {
    const onChanged = vi.fn();
    const { result } = renderHook(() => useRecipeSaved("r1", true, onChanged));
    await act(() => result.current.toggle());
    expect(onChanged).toHaveBeenCalledWith(false);
  });

  it("goes back and tells when it failed", async () => {
    mocks.saveRecipe.mockRejectedValue(new Error("offline"));
    const onChanged = vi.fn();
    const { result } = renderHook(() => useRecipeSaved("r1", false, onChanged));
    await act(() => result.current.toggle());
    expect(result.current.isSaved).toBe(false);
    expect(onChanged).not.toHaveBeenCalled();
    expect(mocks.toastDanger).toHaveBeenCalled();
  });
});
