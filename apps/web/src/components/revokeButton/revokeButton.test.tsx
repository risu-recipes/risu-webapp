import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RevokeButton } from "./revokeButton";

const renderButton = (onRevoke = vi.fn().mockResolvedValue(undefined), isDisabled = false) => {
  render(<RevokeButton label="Revoke" title="Revoke this link?" text="It stops working." isDisabled={isDisabled} onRevoke={onRevoke} />);
  return onRevoke;
};

describe("revokeButton", () => {
  it("asks first and acts only on confirm", async () => {
    const onRevoke = renderButton();
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Revoke this link?" });
    expect(dialog.textContent).toContain("It stops working.");
    expect(onRevoke).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Revoke" }));
    await waitFor(() => expect(onRevoke).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("does nothing when cancelled", async () => {
    const onRevoke = renderButton();
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onRevoke).not.toHaveBeenCalled();
  });
});
