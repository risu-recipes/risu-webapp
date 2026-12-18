import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { useAccountUpdate } from "./useAccountUpdate";

const mocks = vi.hoisted(() => ({
  danger: vi.fn(),
}));

vi.mock("@heroui/react", () => ({ toast: { danger: mocks.danger } }));

describe("useAccountUpdate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("runs the update and returns no error", async () => {
    const update = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAccountUpdate());

    let error = "unset";
    await act(async () => {
      error = await result.current.run(update);
    });

    expect(error).toBe("");
    expect(update).toHaveBeenCalledTimes(1);
    expect(mocks.danger).not.toHaveBeenCalled();
    expect(result.current.isPending).toBe(false);
  });

  it("is pending while running", async () => {
    let finish: () => void = () => {};
    const { result } = renderHook(() => useAccountUpdate());

    let done: Promise<string> = Promise.resolve("");
    act(() => {
      done = result.current.run(() => new Promise<void>((resolve) => (finish = resolve)));
    });
    expect(result.current.isPending).toBe(true);
    await act(async () => {
      finish();
      await done;
    });
    expect(result.current.isPending).toBe(false);
  });

  it("returns the message of a known error code and shows it in a toast", async () => {
    const { result } = renderHook(() => useAccountUpdate());
    let error = "";
    await act(async () => {
      error = await result.current.run(() => Promise.reject(new ApiRequestError(429, "rate_limited", "Slow down")));
    });
    expect(error).toBe("Too many attempts. Try again later.");
    expect(mocks.danger).toHaveBeenCalledWith("Too many attempts. Try again later.");
  });

  it("names a wrong current password as such", async () => {
    const { result } = renderHook(() => useAccountUpdate());
    let error = "";
    await act(async () => {
      error = await result.current.run(() => Promise.reject(new ApiRequestError(400, "INVALID_PASSWORD", "Invalid password")));
    });
    expect(error).toBe("Wrong password");
  });

  it("keeps the message of a plain error", async () => {
    const { result } = renderHook(() => useAccountUpdate());
    let error = "";
    await act(async () => {
      error = await result.current.run(() => Promise.reject(new Error("Needs recent login")));
    });
    expect(error).toBe("Needs recent login");
  });

  it("uses a generic message for errors without one", async () => {
    const { result } = renderHook(() => useAccountUpdate());
    let error = "";
    await act(async () => {
      error = await result.current.run(() => Promise.reject("boom"));
    });
    expect(error).toBe("Failed to update");
    expect(mocks.danger).toHaveBeenCalledWith("Failed to update");
  });
});
