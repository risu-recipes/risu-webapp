import type { AdminUser } from "@risu/shared/admin";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { useUserActions } from "./useUserActions";

const mocks = vi.hoisted(() => ({
  setUserRole: vi.fn(),
  banUser: vi.fn(),
  unbanUser: vi.fn(),
  deleteUser: vi.fn(),
  createResetLink: vi.fn(),
  logOutUserEverywhere: vi.fn(),
  markEmailVerified: vi.fn(),
  turnOffUserTwoFactor: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../../api/admin", () => ({
  setUserRole: mocks.setUserRole,
  banUser: mocks.banUser,
  unbanUser: mocks.unbanUser,
  deleteUser: mocks.deleteUser,
  createResetLink: mocks.createResetLink,
  logOutUserEverywhere: mocks.logOutUserEverywhere,
  markEmailVerified: mocks.markEmailVerified,
  turnOffUserTwoFactor: mocks.turnOffUserTwoFactor,
}));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const user: AdminUser = {
  id: "u1",
  email: "leo@example.com",
  name: "Leo",
  username: "leo",
  displayName: null,
  emailVerified: true,
  twoFactorEnabled: true,
  role: "user",
  banned: false,
  banReason: null,
  banExpires: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  recipeCount: 3,
};

describe("useUserActions", () => {
  const onChanged = vi.fn();
  const onDeleted = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const mock of [mocks.setUserRole, mocks.banUser, mocks.unbanUser, mocks.deleteUser, mocks.logOutUserEverywhere, mocks.markEmailVerified, mocks.turnOffUserTwoFactor]) mock.mockResolvedValue({});
  });

  const setup = () => renderHook(() => useUserActions(user, { onChanged, onDeleted }));

  it("turns off two-factor authentication, reloads the list and tells a failure", async () => {
    const { result } = setup();
    await act(() => result.current.turnOffTwoFactor());
    expect(mocks.turnOffUserTwoFactor).toHaveBeenCalledWith("u1");
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(mocks.toast.success).toHaveBeenCalledWith("Two-factor authentication turned off");
    mocks.turnOffUserTwoFactor.mockRejectedValue(new ApiRequestError(403, "own_account", "no"));
    await act(() => result.current.turnOffTwoFactor());
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(mocks.toast.danger).toHaveBeenCalled();
  });

  it("marks the email as confirmed and reloads the list", async () => {
    const { result } = setup();
    await act(() => result.current.markEmailVerified());
    expect(mocks.markEmailVerified).toHaveBeenCalledWith("u1");
    expect(onChanged).toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith("Email marked as confirmed");
  });

  it("changes the role and reloads the list", async () => {
    const { result } = setup();
    await act(() => result.current.changeRole("admin"));
    expect(mocks.setUserRole).toHaveBeenCalledWith("u1", "admin");
    expect(onChanged).toHaveBeenCalled();
  });

  it("suspends for the chosen time with a trimmed reason", async () => {
    const { result } = setup();
    await act(() => result.current.ban("week", " spam "));
    const [id, body] = mocks.banUser.mock.calls[0];
    expect(id).toBe("u1");
    expect(body.reason).toBe("spam");
    expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now() + 6 * 24 * 3600 * 1000);
    expect(mocks.toast.success).toHaveBeenCalledWith("Leo is suspended");
  });

  it("suspends without an end or a reason", async () => {
    const { result } = setup();
    await act(() => result.current.ban("forever", ""));
    expect(mocks.banUser).toHaveBeenCalledWith("u1", { reason: undefined, expiresAt: undefined });
  });

  it("lifts a suspension", async () => {
    const { result } = setup();
    await act(() => result.current.unban());
    expect(mocks.unbanUser).toHaveBeenCalledWith("u1");
    expect(onChanged).toHaveBeenCalled();
  });

  it("keeps the reset link for the sheet to show", async () => {
    mocks.createResetLink.mockResolvedValue({ link: "https://x/reset-password/t", expiresAt: "2027-01-01T00:00:00.000Z" });
    const { result } = setup();
    await act(() => result.current.makeResetLink());
    expect(result.current.resetLink).toEqual({ link: "https://x/reset-password/t", expiresAt: "2027-01-01T00:00:00.000Z" });
  });

  it("logs the user out everywhere", async () => {
    const { result } = setup();
    await act(() => result.current.logOutEverywhere());
    expect(mocks.logOutUserEverywhere).toHaveBeenCalledWith("u1");
    expect(mocks.toast.success).toHaveBeenCalledWith("Leo is logged out everywhere");
  });

  it("deletes and reports it gone", async () => {
    const { result } = setup();
    await act(() => result.current.remove());
    expect(mocks.deleteUser).toHaveBeenCalledWith("u1");
    expect(onDeleted).toHaveBeenCalled();
  });

  it("explains the last-admin rule and does not reload", async () => {
    mocks.setUserRole.mockRejectedValue(new ApiRequestError(409, "last_admin", "No"));
    const { result } = setup();
    await act(() => result.current.changeRole("user"));
    expect(mocks.toast.danger).toHaveBeenCalledWith("This is the last admin. Make someone else an admin first.");
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("explains the rule against acting on yourself", async () => {
    mocks.banUser.mockRejectedValue(new ApiRequestError(403, "own_account", "No"));
    const { result } = setup();
    await act(() => result.current.ban("day", ""));
    expect(mocks.toast.danger).toHaveBeenCalledWith("You cannot do this to your own account.");
  });
});
