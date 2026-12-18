import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { useDeleteAccount } from "./useDeleteAccount";

const mocks = vi.hoisted(() => ({ deleteAccount: vi.fn(), signOutOfSession: vi.fn(), assign: vi.fn() }));

vi.mock("../../../api/me", () => ({ deleteAccount: mocks.deleteAccount }));
vi.mock("../../../api/auth", () => ({ signOutOfSession: mocks.signOutOfSession }));

describe("useDeleteAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("location", { assign: mocks.assign });
  });

  it("deletes with the password and starts over at the start page", async () => {
    mocks.deleteAccount.mockResolvedValue(undefined);
    const { result } = renderHook(() => useDeleteAccount());
    await act(() => result.current.submit("secret"));
    expect(mocks.deleteAccount).toHaveBeenCalledWith("secret");
    expect(mocks.assign).toHaveBeenCalledWith("/");
  });

  it.each([
    ["wrong_password", "wrongPassword"],
    ["reauth_required", "reauth"],
    ["last_admin", "lastAdmin"],
    ["internal", "other"],
  ])("tells %s as %s and stays", async (code, expected) => {
    mocks.deleteAccount.mockRejectedValue(new ApiRequestError(403, code, "No"));
    const { result } = renderHook(() => useDeleteAccount());
    await act(() => result.current.submit());
    expect(result.current.failure).toBe(expected);
    expect(result.current.isPending).toBe(false);
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  it("logs out and leads to the login that returns here", async () => {
    mocks.signOutOfSession.mockResolvedValue(undefined);
    const { result } = renderHook(() => useDeleteAccount());
    await act(() => result.current.logInAgain());
    expect(mocks.assign).toHaveBeenCalledWith("/login?returnTo=%2Fsettings%2Fdata");
  });
});
