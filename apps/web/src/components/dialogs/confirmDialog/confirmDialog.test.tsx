import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./confirmDialog";

const renderDialog = (props: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) => {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  render(
    <ConfirmDialog isOpen onClose={onClose} title="Delete it?" confirmLabel="Delete" onConfirm={onConfirm} {...props}>
      <p>It is gone for good.</p>
    </ConfirmDialog>
  );
  return { onConfirm, onClose };
};

describe("confirmDialog", () => {
  it("explains and confirms or cancels", () => {
    const { onConfirm, onClose } = renderDialog();
    expect(screen.getByRole("alertdialog", { name: "Delete it?" })).toBeTruthy();
    expect(screen.getByText("It is gone for good.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("only explains without a confirm action", () => {
    renderDialog({ confirmLabel: undefined, onConfirm: undefined });
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  });

  it("waits for the typed name before it can confirm", async () => {
    const { onConfirm } = renderDialog({ typedName: "Plum cake" });
    const confirm = screen.getByRole("button", { name: "Delete" });
    expect(confirm.hasAttribute("disabled") || confirm.getAttribute("aria-disabled") === "true").toBe(true);
    await userEvent.type(screen.getByRole("textbox", { name: "Confirmation" }), "Plum");
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Confirmation" }).getAttribute("placeholder")).toBe("Type \"Plum cake\" to confirm");
    await userEvent.type(screen.getByRole("textbox", { name: "Confirmation" }), " cake");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("forgets the typed name when it closes", async () => {
    const props = { onClose: () => {}, title: "Delete it?", confirmLabel: "Delete", onConfirm: () => {}, typedName: "Plum cake" };
    const { rerender } = render(<ConfirmDialog isOpen {...props} />);
    await userEvent.type(screen.getByRole("textbox", { name: "Confirmation" }), "Plum cake");
    rerender(<ConfirmDialog isOpen={false} {...props} />);
    rerender(<ConfirmDialog isOpen {...props} />);
    expect((screen.getByRole("textbox", { name: "Confirmation" }) as HTMLInputElement).value).toBe("");
  });

  it("shows custom labels and a third action", () => {
    const onExtra = vi.fn();
    const { onClose } = renderDialog({ status: "warning", cancelLabel: "Keep editing", extraAction: { label: "Discard draft", onPress: onExtra, variant: "danger-soft" } });
    fireEvent.click(screen.getByRole("button", { name: "Discard draft" }));
    expect(onExtra).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("uses the primary look for a plain accent confirm and lets the button look be set", () => {
    renderDialog({ status: "accent" });
    expect(screen.getByRole("button", { name: "Delete" }).className).toContain("button--primary");
  });

  it("lets the confirm button look differ from the icon", () => {
    renderDialog({ status: "warning", confirmVariant: "primary" });
    expect(screen.getByRole("button", { name: "Delete" }).className).toContain("button--primary");
  });
});
