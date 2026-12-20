import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSaveToggles } from "./useSaveToggles";

const mocks = vi.hoisted(() => ({ saveCollection: vi.fn(), unsaveCollection: vi.fn() }));

vi.mock("../api/collections", () => ({ saveCollection: mocks.saveCollection, unsaveCollection: mocks.unsaveCollection }));

describe("useSaveToggles", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const fn of Object.values(mocks)) fn.mockResolvedValue(undefined);
  });

  it("saves a collection and remembers it over the loaded value", async () => {
    const { result } = renderHook(() => useSaveToggles());
    expect(result.current.isCollectionSaved("c1", false)).toBe(false);
    await act(() => result.current.toggleCollection("c1", false));
    expect(mocks.saveCollection).toHaveBeenCalledWith("c1");
    expect(result.current.isCollectionSaved("c1", false)).toBe(true);
    await act(() => result.current.toggleCollection("c1", true));
    expect(mocks.unsaveCollection).toHaveBeenCalledWith("c1");
    expect(result.current.isCollectionSaved("c1", true)).toBe(false);
  });

  it("keeps the old state when saving fails", async () => {
    mocks.saveCollection.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useSaveToggles());
    await act(() => result.current.toggleCollection("c1", false));
    expect(result.current.isCollectionSaved("c1", false)).toBe(false);
  });
});
