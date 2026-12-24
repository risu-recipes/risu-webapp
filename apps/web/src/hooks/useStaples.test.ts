import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStaples } from "./useStaples";

const mocks = vi.hoisted(() => ({ getStaples: vi.fn(), saveStaples: vi.fn(), live: { membership: 0 } }));

vi.mock("../api/cook", () => ({ getStaples: mocks.getStaples, saveStaples: mocks.saveStaples }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));

describe("useStaples", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.live.membership = 0;
    mocks.getStaples.mockResolvedValue({ foodIds: ["salt"], household: false });
    mocks.saveStaples.mockImplementation((foodIds: string[]) => Promise.resolve({ foodIds, household: false }));
  });

  it("shows a save at once and counts it, so what depends on the staples loads again", async () => {
    const { result } = renderHook(() => useStaples());
    await waitFor(() => expect(result.current.staples?.foodIds).toEqual(["salt"]));
    expect(result.current.version).toBe(0);
    await act(() => result.current.save(["salt", "garlic"]));
    expect(result.current.staples?.foodIds).toEqual(["salt", "garlic"]);
    expect(result.current.version).toBe(1);
  });

  it("loads the list again after joining or leaving a household, as it is someone else's then", async () => {
    const { result, rerender } = renderHook(() => useStaples());
    await waitFor(() => expect(result.current.staples?.foodIds).toEqual(["salt"]));
    await act(() => result.current.save(["pepper"]));
    mocks.getStaples.mockResolvedValue({ foodIds: ["butter"], household: true });
    mocks.live.membership = 1;
    rerender();
    await waitFor(() => expect(result.current.staples).toEqual({ foodIds: ["butter"], household: true }));
    expect(mocks.getStaples).toHaveBeenCalledTimes(2);
  });
});
