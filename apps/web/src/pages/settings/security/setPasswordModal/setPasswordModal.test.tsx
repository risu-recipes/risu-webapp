import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { SetPasswordModal } from "./setPasswordModal";

const mocks = vi.hoisted(() => ({ setPassword: vi.fn(), onSet: vi.fn(), logInAgain: vi.fn(), toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("../../../../api/me", () => ({ setPassword: mocks.setPassword }));
vi.mock("../../../../utils/auth/reauth", async (importOriginal) => ({ ...(await importOriginal<object>()), logInAgain: mocks.logInAgain }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const open = () => render(<SetPasswordModal isOpen onOpenChange={() => {}} onSet={mocks.onSet} />);
const fillAndSubmit = (password: string) => {
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Set password" }));
};

describe("setPasswordModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("adds the password and says so", async () => {
    mocks.setPassword.mockResolvedValue(undefined);
    open();
    fillAndSubmit("new-secret-1");
    await waitFor(() => expect(mocks.onSet).toHaveBeenCalled());
    expect(mocks.setPassword).toHaveBeenCalledWith("new-secret-1");
  });

  it("offers to log in again when the login is too old", async () => {
    mocks.setPassword.mockRejectedValue(new ApiRequestError(403, "SESSION_NOT_FRESH", "Old"));
    open();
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
    open();
    fillAndSubmit("new-secret-1");
    expect(await screen.findByText("This password is too weak")).toBeTruthy();
    expect(mocks.toast.danger).not.toHaveBeenCalled();
  });
});
