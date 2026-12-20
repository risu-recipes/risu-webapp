import type { MealPlanView } from "@risu/shared/mealPlan";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useEntryActions } from "./useEntryActions";
import { useMealPlan } from "./useMealPlan";

// The plan is edited here while another device edits it too: the real hooks run, only the API and the live channel are faked
const mocks = vi.hoisted(() => ({
  api: { getMealPlan: vi.fn(), addEntry: vi.fn(), deleteEntry: vi.fn(), fillPlan: vi.fn(), patchEntry: vi.fn(), rerollEntry: vi.fn() },
  live: { mealPlan: 0 },
  toast: Object.assign(vi.fn(), { success: vi.fn(), danger: vi.fn() }),
}));

vi.mock("../../api/mealPlan", () => mocks.api);
vi.mock("../../contexts/liveContext", () => ({ useLive: () => mocks.live }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));
vi.mock("react-router", () => ({ useNavigate: () => vi.fn() }));

const range = { from: "2026-12-14", to: "2026-12-20" };
const planAt = (version: number) => ({ plan: { version }, entries: [] }) as unknown as MealPlanView;

/** A request that stays open until the test answers it */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

function renderPlan() {
  return renderHook(() => {
    const plan = useMealPlan(range);
    const actions = useEntryActions(plan.reload);
    // The hook is rendered again when `mocks.live` changes; a state forces that without a provider
    const [renders, setRenders] = useState(0);
    return { ...plan, actions, renders, rerenderNow: () => setRenders((count) => count + 1) };
  });
}

describe("the meal plan edited from two devices", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.live.mealPlan = 0;
    mocks.api.getMealPlan.mockResolvedValue(planAt(1));
    mocks.api.addEntry.mockResolvedValue({});
  });

  it("keeps the newer plan when the answer to an older load arrives last", async () => {
    const { result } = renderPlan();
    await waitFor(() => expect(result.current.view?.plan.version).toBe(1));

    // This device saves an entry: the load that follows is slow (it will show version 2)
    const afterOwnEdit = deferred<MealPlanView>();
    mocks.api.getMealPlan.mockReturnValueOnce(afterOwnEdit.promise);
    await act(() => result.current.actions.place({ date: "2026-12-16", slotId: "dinner" }, { title: "Soup" }));
    await waitFor(() => expect(mocks.api.getMealPlan).toHaveBeenCalledTimes(2));

    // Meanwhile the other device changes the plan (version 3); the live event loads it, and that answer is quick
    mocks.api.getMealPlan.mockResolvedValueOnce(planAt(3));
    mocks.live.mealPlan = 1;
    act(() => result.current.rerenderNow());
    await waitFor(() => expect(result.current.view?.plan.version).toBe(3));

    // The slow, older answer comes in afterwards and is ignored
    await act(async () => afterOwnEdit.resolve(planAt(2)));
    expect(result.current.view?.plan.version).toBe(3);
  });

  it("shows the newer plan once, when a live change arrives while the own edit is still being saved", async () => {
    const { result } = renderPlan();
    await waitFor(() => expect(result.current.view?.plan.version).toBe(1));

    const saving = deferred<unknown>();
    mocks.api.addEntry.mockReturnValueOnce(saving.promise);
    let done!: Promise<boolean>;
    act(() => {
      done = result.current.actions.place({ date: "2026-12-16", slotId: "dinner" }, { title: "Soup" });
    });

    // The other device's change comes in before our save is answered
    mocks.api.getMealPlan.mockResolvedValue(planAt(3));
    mocks.live.mealPlan = 1;
    act(() => result.current.rerenderNow());
    await waitFor(() => expect(result.current.view?.plan.version).toBe(3));

    // Our save finishes; the reload after it must not bring back version 1
    await act(async () => {
      saving.resolve({});
      expect(await done).toBe(true);
    });
    await waitFor(() => expect(mocks.api.getMealPlan.mock.calls.length).toBeGreaterThanOrEqual(3));
    expect(result.current.view?.plan.version).toBe(3);
  });

  it("keeps showing the plan when the load after a live change fails", async () => {
    const { result } = renderPlan();
    await waitFor(() => expect(result.current.view?.plan.version).toBe(1));
    mocks.api.getMealPlan.mockRejectedValue(new Error("offline"));
    mocks.live.mealPlan = 1;
    act(() => result.current.rerenderNow());
    await waitFor(() => expect(mocks.api.getMealPlan).toHaveBeenCalledTimes(2));
    expect(result.current.view?.plan.version).toBe(1);
    expect(result.current.error).toBeUndefined();
  });

  it("leaves the plan as it is and says so when the save fails, even if the other device changed it", async () => {
    const { result } = renderPlan();
    await waitFor(() => expect(result.current.view?.plan.version).toBe(1));
    mocks.api.addEntry.mockRejectedValue(new Error("conflict"));
    mocks.api.getMealPlan.mockResolvedValue(planAt(3));
    mocks.live.mealPlan = 1;
    act(() => result.current.rerenderNow());
    await waitFor(() => expect(result.current.view?.plan.version).toBe(3));
    let saved = true;
    await act(async () => {
      saved = await result.current.actions.place({ date: "2026-12-16", slotId: "dinner" }, { title: "Soup" });
    });
    expect(saved).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalled();
    expect(result.current.view?.plan.version).toBe(3);
  });
});
