import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { PasswordPromptDialog } from "./passwordPromptDialog";

const mocks = vi.hoisted(() => ({ toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const onConfirm = vi.fn();
const onOpenChange = vi.fn();
const open = () =>
  render(
    <PasswordPromptDialog isOpen onOpenChange={onOpenChange} title="Turn off two-factor?" text="Enter it." submitLabel="Turn off" formId="prompt" onConfirm={onConfirm} />
  );
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Turn off" }));

describe("passwordPromptDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    onConfirm.mockResolvedValue(undefined);
  });

  it("needs the password", async () => {
    open();
    submit();
    expect(await screen.findByText("Current password is required")).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirms with the password and closes", async () => {
    open();
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "secret-pass" } });
    submit();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith("secret-pass"));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("shows a wrong password at the field and stays open", async () => {
    onConfirm.mockRejectedValue(new ApiRequestError(400, "INVALID_PASSWORD", "Invalid password"));
    open();
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "nope-nope" } });
    submit();
    expect((await screen.findAllByText("Wrong password")).length).toBeGreaterThan(0);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
