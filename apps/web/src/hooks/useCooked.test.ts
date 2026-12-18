import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCooked } from "./useCooked";

const mocks = vi.hoisted(() => ({ listCooked: vi.fn(), logCooked: vi.fn(), live: { recipes: 0 } }));

vi.mock("../api/cooked", () => ({ listCooked: mocks.listCooked, logCooked: mocks.logCooked }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));

const event = (id: string) => ({ id, recipeId: "r1", userId: "u1", userName: "Jan", cookedAt: "2026-11-24T18:00:00Z", own: true });

describe("useCooked", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.live.recipes = 0;
    mocks.listCooked.mockResolvedValue([event("e1")]);
    mocks.logCooked.mockResolvedValue(event("e2"));
  });

  it("loads the entries of the recipe", async () => {
    const { result } = renderHook(() => useCooked("r1", true));
    expect(result.current.events).toEqual([]);
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    expect(mocks.listCooked).toHaveBeenCalledWith("r1");
  });

  it("loads nothing without an account", async () => {
    const { result } = renderHook(() => useCooked("r1", false));
    await waitFor(() => expect(result.current.events).toEqual([]));
    expect(mocks.listCooked).not.toHaveBeenCalled();
  });

  it("logs the recipe as cooked and shows the new entry", async () => {
    const { result } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    mocks.listCooked.mockResolvedValue([event("e1"), event("e2")]);
    await act(() => result.current.cookedNow());
    expect(mocks.logCooked).toHaveBeenCalledWith("r1");
    await waitFor(() => expect(result.current.events).toHaveLength(2));
  });

  it("loads again when the recipe changed on another device", async () => {
    const { result, rerender } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    mocks.listCooked.mockResolvedValue([]);
    mocks.live.recipes = 1;
    rerender();
    await waitFor(() => expect(result.current.events).toEqual([]));
  });
});
