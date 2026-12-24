import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api/client";
import { rememberLogged, wasLoggedRecently, wasLoggedToday } from "../utils/recipeUtils/cookedToday";
import { useCooked } from "./useCooked";

const mocks = vi.hoisted(() => ({
  listCooked: vi.fn(),
  logCooked: vi.fn(),
  deleteCooked: vi.fn(),
  live: { recipes: 0, changedRecipes: {} as Record<string, number>, recipeResyncs: 0 },
  toast: { success: vi.fn(), danger: vi.fn(), close: vi.fn() },
}));

vi.mock("../api/cooked", () => ({ listCooked: mocks.listCooked, logCooked: mocks.logCooked, deleteCooked: mocks.deleteCooked }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));

const event = (id: string) => ({ id, recipeId: "r1", userId: "u1", userName: "Jan", cookedAt: "2026-11-24T18:00:00Z", own: true });

describe("useCooked", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.live.recipes = 0;
    mocks.live.changedRecipes = {};
    mocks.live.recipeResyncs = 0;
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

  it("counts as logged when the device cannot remember it (storage full or blocked)", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const { result } = renderHook(() => useCooked("r1", true));
    await act(() => expect(result.current.cookedNow()).resolves.toBeUndefined());
    expect(mocks.toast.success).toHaveBeenCalled();
    setItem.mockRestore();
  });

  it("removes another entry from the history and reloads, still knowing it was just cooked", async () => {
    const { result } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    rememberLogged("r1", "e2");
    mocks.deleteCooked.mockResolvedValue(undefined);
    mocks.listCooked.mockResolvedValue([]);
    let done = false;
    await act(async () => {
      done = await result.current.remove(event("e1"));
    });
    expect(done).toBe(true);
    expect(mocks.deleteCooked).toHaveBeenCalledWith("r1", "e1");
    await waitFor(() => expect(result.current.events).toEqual([]));
    expect(wasLoggedToday("r1")).toBe(true);
    expect(wasLoggedRecently("r1")).toBe(true);
  });

  it("forgets it was just cooked when that entry is removed, also after midnight", async () => {
    const { result } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 20, 0, 10) });
    try {
      rememberLogged("r1", "e1", new Date(2026, 11, 19, 23, 50));
      expect(wasLoggedRecently("r1")).toBe(true);
      mocks.deleteCooked.mockResolvedValue(undefined);
      await act(() => result.current.remove(event("e1")));
      expect(wasLoggedRecently("r1")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("says so and keeps the entry when removing fails", async () => {
    const { result } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.deleteCooked.mockRejectedValue(new ApiRequestError(0, "network", "offline"));
    let done = true;
    await act(async () => {
      done = await result.current.remove(event("e1"));
    });
    expect(done).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalledWith("No connection. Check your internet and try again.");
    expect(result.current.events).toHaveLength(1);
  });

  it("loads again when the recipe changed on another device", async () => {
    const { result, rerender } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    mocks.listCooked.mockResolvedValue([]);
    mocks.live.changedRecipes = { r1: 1 };
    rerender();
    await waitFor(() => expect(result.current.events).toEqual([]));
  });

  it("does not load again when another recipe changed", async () => {
    const { result, rerender } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    mocks.live.recipes = 1;
    mocks.live.changedRecipes = { other: 1 };
    rerender();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mocks.listCooked).toHaveBeenCalledTimes(1);
  });

  it("tells it was logged and takes it back with Undo", async () => {
    mocks.deleteCooked.mockResolvedValue(undefined);
    mocks.toast.success.mockReturnValue("toast-1");
    const { result } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    await act(() => result.current.cookedNow());
    expect(mocks.toast.success).toHaveBeenCalledWith("Marked as cooked", expect.objectContaining({ actionProps: expect.objectContaining({ "aria-label": "Undo" }) }));
    const calls = mocks.listCooked.mock.calls.length;
    const { actionProps } = mocks.toast.success.mock.calls[0][1] as { actionProps: { onPress: () => void } };
    await act(async () => actionProps.onPress());
    expect(mocks.toast.close).toHaveBeenCalledWith("toast-1");
    expect(mocks.deleteCooked).toHaveBeenCalledWith("r1", "e2");
    await waitFor(() => expect(mocks.listCooked.mock.calls.length).toBeGreaterThan(calls));
  });

  it("says so when taking it back failed", async () => {
    mocks.deleteCooked.mockRejectedValue(new ApiRequestError(500, "internal", "boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = renderHook(() => useCooked("r1", true));
    await act(() => result.current.cookedNow());
    const { actionProps } = mocks.toast.success.mock.calls[0][1] as { actionProps: { onPress: () => void } };
    await act(async () => actionProps.onPress());
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Could not take it back."));
  });

  it("remembers it was logged today until Undo", async () => {
    mocks.deleteCooked.mockResolvedValue(undefined);
    mocks.toast.success.mockReturnValue("toast-1");
    const { result } = renderHook(() => useCooked("r1", true));
    expect(wasLoggedToday("r1")).toBe(false);
    await act(() => result.current.cookedNow());
    expect(wasLoggedToday("r1")).toBe(true);
    expect(wasLoggedToday("r2")).toBe(false);
    const { actionProps } = mocks.toast.success.mock.calls[0][1] as { actionProps: { onPress: () => void } };
    await act(async () => actionProps.onPress());
    await waitFor(() => expect(wasLoggedToday("r1")).toBe(false));
  });
});
