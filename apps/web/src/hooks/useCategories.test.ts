import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeCategory } from "../test/recipeFixtures";
import { refreshCategories, useCategories } from "./useCategories";

const mocks = vi.hoisted(() => ({ listCategories: vi.fn(), live: { categories: 0 } }));

vi.mock("../api/categories", () => ({ listCategories: mocks.listCategories }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));

const dinner = makeCategory({ id: "c1", name: "Dinner" });

describe("useCategories", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    refreshCategories();
    mocks.live.categories = 0;
    mocks.listCategories.mockResolvedValue([dinner]);
  });

  it("is empty until the categories are loaded", async () => {
    const { result } = renderHook(() => useCategories());
    expect(result.current).toEqual([]);
    await waitFor(() => expect(result.current).toEqual([dinner]));
  });

  it("makes one request for several components", async () => {
    const first = renderHook(() => useCategories());
    const second = renderHook(() => useCategories());
    await waitFor(() => expect(first.result.current).toHaveLength(1));
    await waitFor(() => expect(second.result.current).toHaveLength(1));
    expect(mocks.listCategories).toHaveBeenCalledTimes(1);
  });

  it("loads again when someone changed the categories", async () => {
    const { result, rerender } = renderHook(() => useCategories());
    await waitFor(() => expect(result.current).toHaveLength(1));
    mocks.listCategories.mockResolvedValue([dinner, makeCategory({ id: "c2", name: "Lunch" })]);
    mocks.live.categories = 3;
    rerender();
    await waitFor(() => expect(result.current).toHaveLength(2));
  });

  it("loads again after a refresh", async () => {
    const { result, rerender } = renderHook(() => useCategories());
    await waitFor(() => expect(result.current).toHaveLength(1));
    refreshCategories();
    mocks.live.categories = 1;
    mocks.listCategories.mockResolvedValue([]);
    rerender();
    await waitFor(() => expect(result.current).toEqual([]));
  });

  it("tries again after a failure instead of keeping it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listCategories.mockRejectedValueOnce(new Error("offline"));
    const failed = renderHook(() => useCategories());
    await waitFor(() => expect(mocks.listCategories).toHaveBeenCalledTimes(1));
    failed.unmount();
    await Promise.resolve();
    const { result } = renderHook(() => useCategories());
    await waitFor(() => expect(result.current).toEqual([dinner]));
  });
});
