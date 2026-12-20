import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { PasswordModal } from "./passwordModal";

const mocks = vi.hoisted(() => ({ changePassword: vi.fn(), setPassword: vi.fn(), onSet: vi.fn(), logInAgain: vi.fn(), onOpenChange: vi.fn(), toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("../../../../api/auth", () => ({ changePassword: mocks.changePassword }));
vi.mock("../../../../api/me", () => ({ setPassword: mocks.setPassword }));
vi.mock("../../../../utils/auth/reauth", async (importOriginal) => ({ ...(await importOriginal<object>()), logInAgain: mocks.logInAgain }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const open = () => render(<PasswordModal isOpen askCurrent onOpenChange={mocks.onOpenChange} />);
const fill = (current: string, next: string, confirm: string) => {
  fireEvent.change(screen.getByLabelText("Current password"), { target: { value: current } });
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: next } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirm } });
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Update password" }));

describe("passwordModal asking for the current password", () => {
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

const openToSet = () => render(<PasswordModal isOpen askCurrent={false} onOpenChange={mocks.onOpenChange} onSet={mocks.onSet} />);
const fillAndSubmit = (password: string) => {
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Set password" }));
};

describe("passwordModal adding a password", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("does not ask for the current password", () => {
    openToSet();
    expect(screen.queryByLabelText("Current password")).toBeNull();
  });

  it("adds the password, closes and says so", async () => {
    mocks.setPassword.mockResolvedValue(undefined);
    openToSet();
    fillAndSubmit("new-secret-1");
    await waitFor(() => expect(mocks.onSet).toHaveBeenCalled());
    expect(mocks.setPassword).toHaveBeenCalledWith("new-secret-1");
    expect(mocks.changePassword).not.toHaveBeenCalled();
    expect(mocks.onOpenChange).toHaveBeenCalledWith(false);
    expect(mocks.toast.success).toHaveBeenCalled();
  });

  it("offers to log in again when the login is too old", async () => {
    mocks.setPassword.mockRejectedValue(new ApiRequestError(403, "SESSION_NOT_FRESH", "Old"));
    openToSet();
    fillAndSubmit("new-secret-1");
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
    const options = mocks.toast.danger.mock.calls[0][1] as { actionProps: { children: string; onPress: () => void } };
    expect(options.actionProps.children).toBe("Log in again");
    options.actionProps.onPress();
    expect(mocks.logInAgain).toHaveBeenCalledWith("/settings/security");
    expect(mocks.onSet).not.toHaveBeenCalled();
  });

  it("shows a password the server refuses at the field, without a toast", async () => {
    mocks.setPassword.mockRejectedValue(new ApiRequestError(400, "PASSWORD_TOO_SHORT", "Too short"));
    openToSet();
    fillAndSubmit("new-secret-1");
    expect(await screen.findByText("This password is too weak")).toBeTruthy();
    expect(mocks.toast.danger).not.toHaveBeenCalled();
  });
});
