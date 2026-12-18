import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api/client";
import { useAuthAction } from "./useAuthAction";

describe("useAuthAction", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("stays pending after a success until the page leaves", async () => {
    const { result } = renderHook(() => useAuthAction());
    let done = false;
    await act(async () => {
      done = await result.current.run(() => Promise.resolve());
    });
    expect(done).toBe(true);
    expect(result.current.isPending).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it("can stop being pending after a success", async () => {
    const { result } = renderHook(() => useAuthAction({ keepPending: false }));
    await act(() => result.current.run(() => Promise.resolve()));
    expect(result.current.isPending).toBe(false);
  });

  it("is pending while the action runs", async () => {
    let finish: () => void = () => {};
    const { result } = renderHook(() => useAuthAction({ keepPending: false }));
    let done: Promise<boolean> = Promise.resolve(false);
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

  it("ignores a second call while one is pending", async () => {
    const first = vi.fn(() => new Promise<void>(() => {}));
    const second = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAuthAction());
    act(() => {
      void result.current.run(first);
    });
    await act(() => result.current.run(second));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it("keeps the error message and allows another try", async () => {
    const { result } = renderHook(() => useAuthAction());
    let done = true;
    await act(async () => {
      done = await result.current.run(() => Promise.reject(new Error("Wrong password")));
    });
    expect(done).toBe(false);
    expect(result.current.error).toBe("Wrong password");
    expect(result.current.isPending).toBe(false);

    await act(() => result.current.run(() => Promise.resolve()));
    expect(result.current.error).toBeNull();
  });

  it("tells errors by their code", async () => {
    const { result } = renderHook(() => useAuthAction());
    await act(() => result.current.run(() => Promise.reject(new ApiRequestError(401, "INVALID_EMAIL_OR_PASSWORD", "x"))));
    expect(result.current.error).toBe("Wrong email or password");
  });

  it("prefers the given fallback over the error message", async () => {
    const { result } = renderHook(() => useAuthAction());
    await act(() => result.current.run(() => Promise.reject(new Error("internal")), "Could not sign in"));
    expect(result.current.error).toBe("Could not sign in");
  });

  it("still tells a server error with a message of its own, like a rate limit", async () => {
    const { result } = renderHook(() => useAuthAction());
    await act(() => result.current.run(() => Promise.reject(new ApiRequestError(429, "RESET_MAIL_LIMIT", "x", undefined, 3600)), "Could not send"));
    expect(result.current.error).toBe("We sent several reset links to this address already. Check your inbox, or try again in 60 minutes.");
    await act(() => result.current.run(() => Promise.reject(new ApiRequestError(500, undefined, "x")), "Could not send"));
    expect(result.current.error).toBe("Could not send");
  });

  it("uses a generic message when the error has none", async () => {
    const { result } = renderHook(() => useAuthAction());
    await act(() => result.current.run(() => Promise.reject("boom")));
    expect(result.current.error).toBe("Failed to sign in");
  });

  it("knows a banned account", async () => {
    const { result } = renderHook(() => useAuthAction());
    await act(() => result.current.run(() => Promise.reject(new ApiRequestError(403, "BANNED_USER", "banned"))));
    expect(result.current.isBanned).toBe(true);
  });

  it("clears the error", async () => {
    const { result } = renderHook(() => useAuthAction());
    await act(() => result.current.run(() => Promise.reject(new Error("x"))));
    act(() => result.current.clearError());
    expect(result.current.error).toBeNull();
  });
});
