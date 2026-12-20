import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAdminResource } from "./useAdminResource";

const mocks = vi.hoisted(() => ({ toast: { success: vi.fn(), danger: vi.fn() } }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

interface Item {
  id: string;
}
const toasts = { added: "added", saved: "saved", saveFailed: "save failed", deleted: "deleted", deleteFailed: "delete failed" };
const load = vi.fn();
const create = vi.fn();
const update = vi.fn();
const remove = vi.fn();
const onChanged = vi.fn();

const setup = (liveVersion = 0) =>
  renderHook(({ version }) => useAdminResource<Item, { name: string }>({ load, liveVersion: version, create, update, remove, toasts, onChanged }), { initialProps: { version: liveVersion } });

describe("useAdminResource", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    load.mockResolvedValue([{ id: "a" }]);
  });

  it("loads the list and loads it again when the live counter moves", async () => {
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.data).toEqual([{ id: "a" }]));
    load.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    rerender({ version: 1 });
    await waitFor(() => expect(result.current.data).toHaveLength(2));
  });

  it("creates without an item and updates with one, each telling so and reloading", async () => {
    create.mockResolvedValue({});
    update.mockResolvedValue({});
    const { result } = setup();
    await waitFor(() => expect(result.current.data).toBeDefined());
    await act(async () => expect(await result.current.save(undefined, { name: "x" })).toBe(true));
    expect(create).toHaveBeenCalledWith({ name: "x" });
    expect(mocks.toast.success).toHaveBeenCalledWith("added");
    await act(async () => expect(await result.current.save({ id: "a" }, { name: "y" })).toBe(true));
    expect(update).toHaveBeenCalledWith("a", { name: "y" });
    expect(mocks.toast.success).toHaveBeenCalledWith("saved");
    expect(onChanged).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("deletes and tells so", async () => {
    remove.mockResolvedValue({});
    const { result } = setup();
    await waitFor(() => expect(result.current.data).toBeDefined());
    await act(async () => expect(await result.current.remove({ id: "a" })).toBe(true));
    expect(remove).toHaveBeenCalledWith("a");
    expect(mocks.toast.success).toHaveBeenCalledWith("deleted");
  });

  it("says so when a change fails, and does not reload", async () => {
    create.mockRejectedValue(new Error("nope"));
    const { result } = setup();
    await waitFor(() => expect(result.current.data).toBeDefined());
    await act(async () => expect(await result.current.save(undefined, { name: "x" })).toBe(false));
    expect(mocks.toast.danger).toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
