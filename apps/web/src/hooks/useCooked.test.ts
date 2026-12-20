import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isCookedButtonHidden, localDay as localDayOf } from "../utils/recipeUtils/cookedHidden";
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

  it("removes an older entry from the history and reloads, leaving the cooked button as it is", async () => {
    const { result } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    localStorage.setItem("RecipeCookedToday", JSON.stringify({ r1: localDayOf(new Date()) }));
    mocks.deleteCooked.mockResolvedValue(undefined);
    mocks.listCooked.mockResolvedValue([]);
    let done = false;
    await act(async () => {
      done = await result.current.remove(event("e1"));
    });
    expect(done).toBe(true);
    expect(mocks.deleteCooked).toHaveBeenCalledWith("r1", "e1");
    await waitFor(() => expect(result.current.events).toEqual([]));
    expect(isCookedButtonHidden("r1")).toBe(true);
  });

  it("brings the cooked button back when today's entry is removed", async () => {
    const { result } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    localStorage.setItem("RecipeCookedToday", JSON.stringify({ r1: localDayOf(new Date()) }));
    mocks.deleteCooked.mockResolvedValue(undefined);
    await act(() => result.current.remove({ ...event("e1"), cookedAt: new Date().toISOString() }));
    expect(isCookedButtonHidden("r1")).toBe(false);
  });

  it("says so and keeps the entry when removing fails", async () => {
    const { result } = renderHook(() => useCooked("r1", true));
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.deleteCooked.mockRejectedValue(new Error("offline"));
    let done = true;
    await act(async () => {
      done = await result.current.remove(event("e1"));
    });
    expect(done).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalledWith("Could not remove the entry.");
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
    expect(mocks.toast.success).toHaveBeenCalledWith("Marked as cooked", expect.objectContaining({ actionProps: expect.objectContaining({ children: "Undo" }) }));
    const calls = mocks.listCooked.mock.calls.length;
    const { actionProps } = mocks.toast.success.mock.calls[0][1] as { actionProps: { onPress: () => void } };
    await act(async () => actionProps.onPress());
    expect(mocks.toast.close).toHaveBeenCalledWith("toast-1");
    expect(mocks.deleteCooked).toHaveBeenCalledWith("r1", "e2");
    await waitFor(() => expect(mocks.listCooked.mock.calls.length).toBeGreaterThan(calls));
  });

  it("says so when taking it back failed", async () => {
    mocks.deleteCooked.mockRejectedValue(new Error("offline"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = renderHook(() => useCooked("r1", true));
    await act(() => result.current.cookedNow());
    const { actionProps } = mocks.toast.success.mock.calls[0][1] as { actionProps: { onPress: () => void } };
    await act(async () => actionProps.onPress());
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Could not take it back."));
  });

  it("keeps the button hidden for the rest of the day once logged, and shows it again after Undo", async () => {
    mocks.deleteCooked.mockResolvedValue(undefined);
    mocks.toast.success.mockReturnValue("toast-1");
    const { result } = renderHook(() => useCooked("r1", true));
    expect(result.current.pressedToday).toBe(false);
    await act(() => result.current.cookedNow());
    expect(result.current.pressedToday).toBe(true);
    expect(isCookedButtonHidden("r1")).toBe(true);
    const { actionProps } = mocks.toast.success.mock.calls[0][1] as { actionProps: { onPress: () => void } };
    await act(async () => actionProps.onPress());
    await waitFor(() => expect(result.current.pressedToday).toBe(false));
  });

  it("stays hidden after a reload of the page", async () => {
    localStorage.clear();
    const first = renderHook(() => useCooked("r1", true));
    await act(() => first.result.current.cookedNow());
    first.unmount();
    const again = renderHook(() => useCooked("r1", true));
    const other = renderHook(() => useCooked("r2", true));
    expect(again.result.current.pressedToday).toBe(true);
    expect(other.result.current.pressedToday).toBe(false);
    // Let their loads finish inside the test: a render React schedules after the last test ends finds no window
    await waitFor(() => expect(again.result.current.events).toHaveLength(1));
    await waitFor(() => expect(other.result.current.events).toHaveLength(1));
  });
});
