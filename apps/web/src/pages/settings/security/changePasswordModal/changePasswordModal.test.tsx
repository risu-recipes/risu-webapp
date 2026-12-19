import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { ChangePasswordModal } from "./changePasswordModal";

const mocks = vi.hoisted(() => ({ changePassword: vi.fn(), onOpenChange: vi.fn(), toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("../../../../api/auth", () => ({ changePassword: mocks.changePassword }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const open = () => render(<ChangePasswordModal isOpen onOpenChange={mocks.onOpenChange} />);
const fill = (current: string, next: string, confirm: string) => {
  fireEvent.change(screen.getByLabelText("Current password"), { target: { value: current } });
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: next } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirm } });
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Update password" }));

describe("changePasswordModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.changePassword.mockResolvedValue(undefined);
  });

  it("sends the current and the new password, closes and says so", async () => {
    open();
    fill("old-secret", "new-secret-1", "new-secret-1");
    submit();
    await waitFor(() => expect(mocks.changePassword).toHaveBeenCalledWith("old-secret", "new-secret-1"));
    await waitFor(() => expect(mocks.onOpenChange).toHaveBeenCalledWith(false));
    expect(mocks.toast.success).toHaveBeenCalledWith("Password updated", expect.anything());
  });

  it("does not send when the confirmation does not match", async () => {
    open();
    fill("old-secret", "new-secret-1", "new-secret-2");
    submit();
    expect(await screen.findByText("Passwords do not match")).toBeTruthy();
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it("does not send a new password that is too short", async () => {
    open();
    fill("old-secret", "short", "short");
    submit();
    expect(await screen.findByText(/Password must be at least \d+ characters/)).toBeTruthy();
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it("does not send without the current password", async () => {
    open();
    fill("", "new-secret-1", "new-secret-1");
    submit();
    expect(await screen.findByText("Current password is required")).toBeTruthy();
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it("shows a wrong current password at its field and stays open", async () => {
    mocks.changePassword.mockRejectedValue(new ApiRequestError(400, "INVALID_PASSWORD", "Invalid password"));
    open();
    fill("nope-nope", "new-secret-1", "new-secret-1");
    submit();
    expect(await screen.findAllByText("Wrong password")).not.toHaveLength(0);
    expect(mocks.toast.danger).not.toHaveBeenCalled();
    expect(mocks.onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("shows a new password the server refuses at the new password, and a lockout as a toast", async () => {
    mocks.changePassword.mockRejectedValueOnce(new ApiRequestError(400, "PASSWORD_TOO_SHORT", "Too short"));
    open();
    fill("old-secret-1", "new-secret-1", "new-secret-1");
    submit();
    expect(await screen.findByText("This password is too weak")).toBeTruthy();
    expect(screen.getByLabelText("New password").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Current password").getAttribute("aria-invalid")).toBeNull();
    expect(mocks.toast.danger).not.toHaveBeenCalled();
    mocks.changePassword.mockRejectedValueOnce(new ApiRequestError(423, "PASSWORD_LOCKED", "Locked"));
    fill("old-secret-1", "longer-secret-2", "longer-secret-2");
    submit();
    await waitFor(() => expect(mocks.changePassword).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
  });
});
