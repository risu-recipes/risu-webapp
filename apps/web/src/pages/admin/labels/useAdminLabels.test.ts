import type { Label } from "@risu/shared/label";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAdminLabels } from "./useAdminLabels";

const mocks = vi.hoisted(() => ({
  api: { listLabels: vi.fn(), createLabel: vi.fn(), updateLabel: vi.fn(), deleteLabel: vi.fn() },
  refreshLabels: vi.fn(),
  live: { labels: 0 },
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/api/labels", () => mocks.api);
vi.mock("@/hooks/useLabels", () => ({ refreshLabels: mocks.refreshLabels }));
vi.mock("@/contexts/liveContext", () => ({ useLive: () => mocks.live }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const label = (id: string, text = id.toUpperCase()): Label => ({ id, text, color: "sky", icon: "flag" });
const values = { text: "Quick", color: "sky", icon: "clock" } as const;

describe("useAdminLabels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.api.listLabels.mockResolvedValue([label("a"), label("b"), label("c")]);
  });

  const ids = (labels: Label[]) => labels.map((l) => l.id);

  it("creates and edits labels, telling the outcome and loading the list again", async () => {
    mocks.api.createLabel.mockResolvedValue(label("d"));
    mocks.api.updateLabel.mockResolvedValue(label("a"));
    const { result } = renderHook(() => useAdminLabels());
    await waitFor(() => expect(result.current.labels).toHaveLength(3));
    await act(async () => expect(await result.current.save(undefined, values)).toBe(true));
    expect(mocks.toast.success).toHaveBeenCalledWith("Label added");
    expect(mocks.refreshLabels).toHaveBeenCalledTimes(1);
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

  it("lists the labels alphabetically in the app language", async () => {
    mocks.api.listLabels.mockResolvedValue([label("v", "Verified"), label("u", "überarbeiten"), label("a", "Ausprobieren")]);
    const { result } = renderHook(() => useAdminLabels());
    await waitFor(() => expect(result.current.labels).toHaveLength(3));
    expect(ids(result.current.labels)).toEqual(["a", "u", "v"]);
  });
});
