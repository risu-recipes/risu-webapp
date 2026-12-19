import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { useAccountUpdate, WEAK_PASSWORD_CODES, WRONG_PASSWORD_CODES } from "./useAccountUpdate";

const mocks = vi.hoisted(() => ({
  danger: vi.fn(),
  logInAgain: vi.fn(),
}));

vi.mock("@heroui/react", () => ({ toast: { danger: mocks.danger } }));
vi.mock("../../../../utils/auth/reauth", async (importOriginal) => ({ ...(await importOriginal<object>()), logInAgain: mocks.logInAgain }));

const fields = { current: WRONG_PASSWORD_CODES, new: WEAK_PASSWORD_CODES };

async function runWith(error: unknown, fieldCodes = fields) {
  const { result } = renderHook(() => useAccountUpdate(fieldCodes));
  let outcome: Awaited<ReturnType<typeof result.current.run>> = { done: true };
  await act(async () => {
    outcome = await result.current.run(() => Promise.reject(error));
  });
  return outcome;
}

describe("useAccountUpdate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("runs the update and says it is done", async () => {
    const update = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useAccountUpdate());
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.run(update);
    });
    expect(outcome).toEqual({ done: true });
    expect(update).toHaveBeenCalledTimes(1);
    expect(mocks.danger).not.toHaveBeenCalled();
    expect(result.current.isPending).toBe(false);
  });

  it("is pending while running", async () => {
    let finish: () => void = () => {};
    const { result } = renderHook(() => useAccountUpdate());
    let done: Promise<unknown> = Promise.resolve();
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

  it("returns a wrong current password for its field, without a toast", async () => {
    expect(await runWith(new ApiRequestError(400, "INVALID_PASSWORD", "Invalid password"))).toEqual({ done: false, field: "current", message: "Wrong password" });
    expect(mocks.danger).not.toHaveBeenCalled();
  });

  it("puts a password the server finds too short on the new password, not the current one", async () => {
    expect(await runWith(new ApiRequestError(400, "PASSWORD_TOO_SHORT", "Too short"))).toMatchObject({ field: "new" });
  });

  it("tells any other error in a toast only", async () => {
    expect(await runWith(new ApiRequestError(429, "rate_limited", "Slow down"))).toEqual({ done: false, message: "Too many attempts. Try again later." });
    expect(mocks.danger).toHaveBeenCalledWith("Too many attempts. Try again later.", undefined);
    await runWith("boom");
    expect(mocks.danger).toHaveBeenLastCalledWith("Failed to update", undefined);
  });

  it("offers to log in again when the server wants a recent login", async () => {
    await runWith(new ApiRequestError(403, "SESSION_NOT_FRESH", "Old"));
    const [message, options] = mocks.danger.mock.calls[0] as [string, { actionProps: { children: string; onPress: () => void } }];
    expect(message).toBe("Please log in again to make this change");
    expect(options.actionProps.children).toBe("Log in again");
    options.actionProps.onPress();
    expect(mocks.logInAgain).toHaveBeenCalledWith("/settings/security");
  });
});
