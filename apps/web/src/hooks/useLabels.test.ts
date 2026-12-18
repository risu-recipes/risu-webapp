import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLabels } from "./useLabels";

const mocks = vi.hoisted(() => ({ listLabels: vi.fn(), live: { labels: 0 } }));

vi.mock("../api/labels", () => ({ listLabels: mocks.listLabels }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));

const toTry = { id: "l1", text: "To try", color: "mint", icon: "flag", position: 0 };

describe("useLabels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.live.labels = 0;
    mocks.listLabels.mockResolvedValue([toTry]);
  });

  it("is empty until the labels are loaded", async () => {
    const { result } = renderHook(() => useLabels());
    expect(result.current).toEqual({ labels: [], isLoading: true });
    await waitFor(() => expect(result.current.labels).toEqual([toTry]));
  });

  it("loads again when the admin changed the labels", async () => {
    const { result, rerender } = renderHook(() => useLabels());
    await waitFor(() => expect(result.current.labels).toHaveLength(1));
    mocks.listLabels.mockResolvedValue([]);
    mocks.live.labels = 1;
    rerender();
    await waitFor(() => expect(result.current.labels).toEqual([]));
  });
});
