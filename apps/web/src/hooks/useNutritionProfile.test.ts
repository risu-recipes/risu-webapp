import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetNutritionProfileCache, storeNutritionProfile, useNutritionProfile } from "./useNutritionProfile";

const mocks = vi.hoisted(() => ({ getNutritionProfile: vi.fn(), user: { id: "u1" } as { id: string } | null }));

vi.mock("../api/nutritionProfile", () => ({ getNutritionProfile: mocks.getNutritionProfile }));
vi.mock("../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));

const thisYear = new Date().getFullYear();
const profile = { formula: "male", birthYear: thisYear - 34, heightCm: 180, weightKg: 78, activity: "light", goalPercent: 0, ownKcal: null, updatedAt: "2026-12-01T00:00:00.000Z" } as const;

describe("useNutritionProfile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetNutritionProfileCache();
    mocks.user = { id: "u1" };
    mocks.getNutritionProfile.mockResolvedValue(profile);
  });

  it("loads the profile and works out the day", async () => {
    const { result } = renderHook(() => useNutritionProfile());
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.profile).toEqual(profile);
    expect(result.current.needs).toMatchObject({ restingKcal: 1740, kcal: 2390 });
  });

  it("makes one request for the whole session", async () => {
    const first = renderHook(() => useNutritionProfile());
    await waitFor(() => expect(first.result.current.profile).not.toBeNull());
    first.unmount();
    const second = renderHook(() => useNutritionProfile());
    await waitFor(() => expect(second.result.current.profile).not.toBeNull());
    expect(mocks.getNutritionProfile).toHaveBeenCalledTimes(1);
  });

  it("shows a saved or removed profile everywhere without asking the server", async () => {
    const { result } = renderHook(() => useNutritionProfile());
    await waitFor(() => expect(result.current.profile).not.toBeNull());
    act(() => storeNutritionProfile("u1", { ...profile, ownKcal: 2000 }));
    await waitFor(() => expect(result.current.needs?.kcal).toBe(2000));
    act(() => storeNutritionProfile("u1", null));
    await waitFor(() => expect(result.current.profile).toBeNull());
    expect(result.current.needs).toBeNull();
    expect(mocks.getNutritionProfile).toHaveBeenCalledTimes(1);
  });

  it("asks nothing for visitors, and loads again for another person", async () => {
    mocks.user = null;
    const { result, rerender } = renderHook(() => useNutritionProfile());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.profile).toBeNull();
    expect(mocks.getNutritionProfile).not.toHaveBeenCalled();
    mocks.user = { id: "u2" };
    rerender();
    await waitFor(() => expect(result.current.profile).not.toBeNull());
    expect(mocks.getNutritionProfile).toHaveBeenCalledTimes(1);
  });

  it("tries again after a failed load", async () => {
    mocks.getNutritionProfile.mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = renderHook(() => useNutritionProfile());
    await waitFor(() => expect(result.current.error).toBeDefined());
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.profile).not.toBeNull());
  });
});
