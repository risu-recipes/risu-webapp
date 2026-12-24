import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderHookWithProviders } from "@/test/renderWithProviders";
import { useCookLeave } from "./useCookLeave";

const render = (activeCount: number) => {
  const stopTimers = vi.fn();
  const view = renderHookWithProviders(({ active }) => useCookLeave(active, stopTimers), {
    route: "/recipe/r1/cook",
    otherRoutes: { "/recipe/r1": "The recipe" },
    initialProps: { active: activeCount },
  });
  return { ...view, stopTimers, goAway: () => act(() => view.router.navigate("/recipe/r1")), path: () => view.router.state.location.pathname };
};

describe("useCookLeave", () => {
  it("lets everyone out while no timer runs", async () => {
    const { goAway, path, stopTimers } = render(0);
    await goAway();
    expect(path()).toBe("/recipe/r1");
    expect(stopTimers).not.toHaveBeenCalled();
  });

  it("holds a navigation while a timer runs, and forgets it when the person stays", async () => {
    const { result, goAway, path, stopTimers } = render(1);
    await goAway();
    expect(result.current.isAsking).toBe(true);
    await act(async () => result.current.stay());
    expect(result.current.isAsking).toBe(false);
    expect(path()).toBe("/recipe/r1/cook");
    expect(stopTimers).not.toHaveBeenCalled();
  });

  it("stops the timers and goes on when the person leaves", async () => {
    const { result, goAway, path, stopTimers } = render(1);
    await goAway();
    await act(async () => result.current.leave());
    expect(stopTimers).toHaveBeenCalledOnce();
    expect(path()).toBe("/recipe/r1");
  });

  it("asks before an action too, and leaves the timers running until it says that it is done", async () => {
    const { result, goAway, path, stopTimers } = render(1);
    const cookedIt = vi.fn();
    act(() => result.current.guard(cookedIt));
    expect(cookedIt).not.toHaveBeenCalled();
    expect(result.current.isAsking).toBe(true);
    await act(async () => result.current.leave());
    expect(cookedIt).toHaveBeenCalledOnce();
    expect(stopTimers).not.toHaveBeenCalled();
    act(() => result.current.release());
    expect(stopTimers).toHaveBeenCalledOnce();
    await goAway();
    expect(path()).toBe("/recipe/r1");
  });

  it("runs an action at once without a timer", () => {
    const { result } = render(0);
    const cookedIt = vi.fn();
    act(() => result.current.guard(cookedIt));
    expect(cookedIt).toHaveBeenCalledOnce();
    expect(result.current.isAsking).toBe(false);
  });

  it("asks again when a new timer starts after leaving was allowed", async () => {
    const { result, rerender, goAway, path } = render(1);
    act(() => result.current.release());
    rerender({ active: 0 });
    rerender({ active: 1 });
    await goAway();
    expect(result.current.isAsking).toBe(true);
    expect(path()).toBe("/recipe/r1/cook");
  });
});
