import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { getRecipeStepProgress, setRecipeStepProgress } from "../utils/recipeUtils/storeStepProgression";
import { useStepProgress } from "./useStepProgress";

describe("useStepProgress", () => {
  beforeEach(() => localStorage.clear());

  it("starts with the default progress", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    expect(result.current).toMatchObject({ current: 0, done: [], amountMultiplier: 1 });
  });

  it("goTo moves the current step without marking anything done", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.goTo(3));
    expect(result.current.current).toBe(3);
    expect(result.current.done).toEqual([]);
  });

  it("goTo can mark one step as not done on the way, in one change", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.complete(0, 3));
    act(() => result.current.complete(1, 3));
    act(() => result.current.complete(2, 3));
    act(() => result.current.goTo(0, 2));
    expect(result.current.current).toBe(0);
    expect(result.current.done).toEqual([0, 1]);
    expect(getRecipeStepProgress("r1")).toMatchObject({ current: 0, done: [0, 1] });
  });

  it("complete marks the step done and moves on", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.complete(0, 3));
    expect(result.current.current).toBe(1);
    expect(result.current.done).toEqual([0]);
  });

  it("complete stays on the last step", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.complete(2, 3));
    expect(result.current.current).toBe(2);
    expect(result.current.done).toEqual([2]);
  });

  it("complete does not add a step twice", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.complete(0, 3));
    act(() => result.current.complete(0, 3));
    expect(result.current.done).toEqual([0]);
  });

  it("back moves to the previous step and un-does it", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.complete(0, 3));
    act(() => result.current.complete(1, 3));
    act(() => result.current.back(2));
    expect(result.current.current).toBe(1);
    expect(result.current.done).toEqual([0]);
  });

  it("back on the first step stays there", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.back(0));
    expect(result.current.current).toBe(0);
  });

  it("undo un-does a step and stays on it", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.complete(0, 3));
    act(() => result.current.complete(1, 3));
    act(() => result.current.undo(0));
    expect(result.current.current).toBe(0);
    expect(result.current.done).toEqual([1]);
  });

  it("reset clears done steps and returns to the first, keeping the multiplier", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.setAmountMultiplier(2));
    act(() => result.current.complete(0, 3));
    act(() => result.current.reset());
    expect(result.current).toMatchObject({ current: 0, done: [], amountMultiplier: 2 });
  });

  it("sets the multiplier without touching the steps", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.complete(0, 3));
    act(() => result.current.setAmountMultiplier(1.5));
    expect(result.current).toMatchObject({ current: 1, done: [0], amountMultiplier: 1.5 });
  });

  it("persists every change per recipe", () => {
    const { result } = renderHook(() => useStepProgress("r1"));
    act(() => result.current.complete(0, 3));
    expect(getRecipeStepProgress("r1")).toEqual({ current: 1, done: [0], amountMultiplier: 1 });
    expect(getRecipeStepProgress("r2").done).toEqual([]);
  });

  it("restores stored progress on mount", () => {
    setRecipeStepProgress("r1", { current: 2, done: [0, 1], amountMultiplier: 3 });
    const { result } = renderHook(() => useStepProgress("r1"));
    expect(result.current).toMatchObject({ current: 2, done: [0, 1], amountMultiplier: 3 });
  });

  it("loads the stored progress again when the recipe changes", () => {
    setRecipeStepProgress("r2", { current: 4, done: [3], amountMultiplier: 2 });
    const { result, rerender } = renderHook(({ id }) => useStepProgress(id), {
      initialProps: { id: "r1" },
    });
    act(() => result.current.goTo(1));
    rerender({ id: "r2" });
    expect(result.current).toMatchObject({ current: 4, done: [3], amountMultiplier: 2 });
    // and a change now writes to the new recipe, leaving the old one alone
    act(() => result.current.goTo(5));
    expect(getRecipeStepProgress("r2").current).toBe(5);
    expect(getRecipeStepProgress("r1").current).toBe(1);
  });
});
