import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ResponsiveDialog } from "./responsiveDialog";

describe("responsive dialog", () => {
  it("has one Cancel button for every footer, in the tertiary look", async () => {
    const onCancel = vi.fn();
    render(
      <ResponsiveDialog isOpen onOpenChange={vi.fn()} title="Rename">
        <ResponsiveDialog.Body>Body</ResponsiveDialog.Body>
        <ResponsiveDialog.Footer>
          <ResponsiveDialog.Cancel onPress={onCancel} />
        </ResponsiveDialog.Footer>
      </ResponsiveDialog>
    );
    const cancel = await screen.findByRole("button", { name: "Cancel" });
    expect(cancel.className).toContain("button--tertiary");
    await userEvent.click(cancel);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
