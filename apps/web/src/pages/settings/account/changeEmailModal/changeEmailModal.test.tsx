import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { ChangeEmailModal } from "./changeEmailModal";

const mocks = vi.hoisted(() => ({ changeEmail: vi.fn(), refresh: vi.fn(), instance: { emailEnabled: false }, toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("../../../../api/auth", () => ({ changeEmail: mocks.changeEmail }));
vi.mock("../../../../contexts/authContext", () => ({ useAuth: () => ({ refresh: mocks.refresh }) }));
vi.mock("../../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const open = (hasPassword: boolean) => render(<ChangeEmailModal hasPassword={hasPassword} isOpen onOpenChange={() => {}} />);
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Update email" }));

describe("changeEmailModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.changeEmail.mockResolvedValue(undefined);
  });

  it("asks for the current password and sends it with the new email", async () => {
    open(true);
    fireEvent.change(screen.getByLabelText("New email"), { target: { value: "new@example.com" } });
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "secret-pass" } });
    submit();
    await waitFor(() => expect(mocks.changeEmail).toHaveBeenCalledWith("new@example.com", "secret-pass"));
  });

  it("reads the account again after the change, so the new address shows", async () => {
    open(false);
    fireEvent.change(screen.getByLabelText("New email"), { target: { value: "new@example.com" } });
    submit();
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
    expect(mocks.toast.success).toHaveBeenCalledWith("Email updated", expect.anything());
  });

  it("does not send without the password", async () => {
    open(true);
    fireEvent.change(screen.getByLabelText("New email"), { target: { value: "new@example.com" } });
    submit();
    expect(await screen.findByText("Current password is required")).toBeTruthy();
    expect(mocks.changeEmail).not.toHaveBeenCalled();
  });

  it("has no password field for an account without a password", async () => {
    open(false);
    expect(screen.queryByLabelText("Current password")).toBeNull();
    fireEvent.change(screen.getByLabelText("New email"), { target: { value: "new@example.com" } });
    submit();
    await waitFor(() => expect(mocks.changeEmail).toHaveBeenCalledWith("new@example.com", undefined));
  });

  it("shows a wrong password at the password field", async () => {
    mocks.changeEmail.mockRejectedValue(new ApiRequestError(403, "WRONG_PASSWORD", "Wrong"));
    open(true);
    fireEvent.change(screen.getByLabelText("New email"), { target: { value: "new@example.com" } });
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "nope-nope" } });
    submit();
    expect(await screen.findAllByText("Wrong password")).not.toHaveLength(0);
  });

  it("asks to sign in again when the session is too old", async () => {
    mocks.changeEmail.mockRejectedValue(new ApiRequestError(403, "REAUTH_REQUIRED", "Old"));
    open(false);
    fireEvent.change(screen.getByLabelText("New email"), { target: { value: "new@example.com" } });
    submit();
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Please log in again to make this change", { actionProps: expect.objectContaining({ children: "Log in again" }) }));
    // Not also at a field
    expect(screen.queryByText("Please log in again to make this change")).toBeNull();
  });
});
