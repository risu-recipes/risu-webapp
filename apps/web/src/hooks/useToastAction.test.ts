import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api/client";
import { useToastAction } from "./useToastAction";

const mocks = vi.hoisted(() => ({ toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

describe("useToastAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("runs the action and confirms", async () => {
    const action = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useToastAction());
    let done = false;
    await act(async () => {
      done = await result.current.run(action, { success: "Saved", failure: "Failed" });
    });
    expect(done).toBe(true);
    expect(mocks.toast.success).toHaveBeenCalledWith("Saved");
    expect(result.current.isPending).toBe(false);
  });

  it("stays quiet on success without a message", async () => {
    const { result } = renderHook(() => useToastAction());
    await act(() => result.current.run(async () => {}, { failure: "Failed" }));
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });

  it("tells what failed, by the code when there is one", async () => {
    const { result } = renderHook(() => useToastAction());
    await act(() => result.current.run(() => Promise.reject(new Error("boom")), { failure: "Failed" }));
    expect(mocks.toast.danger).toHaveBeenCalledWith("boom");
    await act(() => result.current.run(() => Promise.reject(new ApiRequestError(409, "last_admin", "x")), { failure: "Failed" }));
    expect(mocks.toast.danger).toHaveBeenLastCalledWith("This is the last admin. Make someone else an admin first.");
  });

  it("tells a call's failure with that call's own message, when it gives one", async () => {
    const { result } = renderHook(() => useToastAction(() => "From the hook"));
    await act(() => result.current.run(() => Promise.reject(new Error("boom")), { failure: "Failed", errorMessage: (_error, fallback) => `${fallback}: own` }));
    expect(mocks.toast.danger).toHaveBeenLastCalledWith("Failed: own");
    await act(() => result.current.run(() => Promise.reject(new Error("boom")), { failure: "Failed" }));
    expect(mocks.toast.danger).toHaveBeenLastCalledWith("From the hook");
  });

  it("ignores a second call while one runs", async () => {
    let finish: () => void = () => {};
    const first = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const second = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useToastAction());
    let pending: Promise<boolean> = Promise.resolve(false);
    act(() => {
      pending = result.current.run(first, { failure: "Failed" });
    });
    await act(async () => {
      expect(await result.current.run(second, { failure: "Failed" })).toBe(false);
    });
    expect(second).not.toHaveBeenCalled();
    await act(async () => {
      finish();
      await pending;
    });
  });
});
