import type { Label } from "@risu/shared/label";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAdminLabels } from "./useAdminLabels";

const mocks = vi.hoisted(() => ({
  api: { listLabels: vi.fn(), createLabel: vi.fn(), updateLabel: vi.fn(), deleteLabel: vi.fn(), setLabelOrder: vi.fn() },
  live: { labels: 0 },
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../api/labels", () => mocks.api);
vi.mock("../../../contexts/liveContext", () => ({ useLive: () => mocks.live }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const label = (id: string, position: number): Label => ({ id, text: id.toUpperCase(), color: "sky", icon: "flag", position });
const values = { text: "Quick", color: "sky", icon: "clock" } as const;

describe("useAdminLabels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.api.listLabels.mockResolvedValue([label("a", 0), label("b", 1), label("c", 2)]);
  });

  const ids = (labels: Label[]) => labels.map((l) => l.id);

  it("creates and edits labels, telling the outcome and loading the list again", async () => {
    mocks.api.createLabel.mockResolvedValue(label("d", 3));
    mocks.api.updateLabel.mockResolvedValue(label("a", 0));
    const { result } = renderHook(() => useAdminLabels());
    await waitFor(() => expect(result.current.labels).toHaveLength(3));
    await act(async () => expect(await result.current.save(undefined, values)).toBe(true));
    expect(mocks.toast.success).toHaveBeenCalledWith("Label added");
    await act(async () => expect(await result.current.save(result.current.labels[0], values)).toBe(true));
    expect(mocks.api.updateLabel).toHaveBeenCalledWith("a", values);
    expect(mocks.toast.success).toHaveBeenCalledWith("Label saved");
    await waitFor(() => expect(mocks.api.listLabels).toHaveBeenCalledTimes(3));
  });

  it("tells when saving or deleting failed", async () => {
    mocks.api.createLabel.mockRejectedValue(new Error("no"));
    mocks.api.deleteLabel.mockRejectedValue(new Error("no"));
    const { result } = renderHook(() => useAdminLabels());
    await waitFor(() => expect(result.current.labels).toHaveLength(3));
    await act(async () => expect(await result.current.save(undefined, values)).toBe(false));
    await act(async () => expect(await result.current.remove(result.current.labels[0])).toBe(false));
    expect(mocks.toast.danger).toHaveBeenCalledTimes(2);
  });

  it("deletes a label", async () => {
    mocks.api.deleteLabel.mockResolvedValue(undefined);
    const { result } = renderHook(() => useAdminLabels());
    await waitFor(() => expect(result.current.labels).toHaveLength(3));
    await act(async () => expect(await result.current.remove(result.current.labels[1])).toBe(true));
    expect(mocks.api.deleteLabel).toHaveBeenCalledWith("b");
    expect(mocks.toast.success).toHaveBeenCalledWith("Label deleted");
  });

  it("shows a move at once and saves the whole order", async () => {
    let finish!: (labels: Label[]) => void;
    mocks.api.setLabelOrder.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useAdminLabels());
    await waitFor(() => expect(result.current.labels).toHaveLength(3));
    let moving!: Promise<void>;
    act(() => {
      moving = result.current.move("c", "up");
    });
    expect(ids(result.current.labels)).toEqual(["a", "c", "b"]);
    expect(mocks.api.setLabelOrder).toHaveBeenCalledWith(["a", "c", "b"]);
    mocks.api.listLabels.mockResolvedValue([label("a", 0), label("c", 1), label("b", 2)]);
    await act(async () => {
      finish([]);
      await moving;
    });
    await waitFor(() => expect(mocks.api.listLabels).toHaveBeenCalledTimes(2));
    expect(ids(result.current.labels)).toEqual(["a", "c", "b"]);
  });

  it("goes back to the saved order when saving the order failed", async () => {
    mocks.api.setLabelOrder.mockRejectedValue(new Error("no"));
    const { result } = renderHook(() => useAdminLabels());
    await waitFor(() => expect(result.current.labels).toHaveLength(3));
    await act(() => result.current.move("a", "down"));
    expect(mocks.toast.danger).toHaveBeenCalledWith("Could not save the order");
    await waitFor(() => expect(ids(result.current.labels)).toEqual(["a", "b", "c"]));
  });
});
