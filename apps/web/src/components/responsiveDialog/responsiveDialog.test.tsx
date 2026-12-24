import { Input, NumberField } from "@heroui/react";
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

  it("closes on Escape at once when it is not animating", async () => {
    const onOpenChange = vi.fn();
    render(
      <ResponsiveDialog isOpen onOpenChange={onOpenChange} title="Rename">
        <ResponsiveDialog.Body>Body</ResponsiveDialog.Body>
      </ResponsiveDialog>
    );
    await screen.findByRole("dialog", { name: "Rename" });
    await userEvent.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("hands over a number still being typed when it is dismissed", async () => {
    const onChange = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ResponsiveDialog isOpen onOpenChange={onOpenChange} title="Servings">
        <ResponsiveDialog.Body>
          <NumberField aria-label="Servings" defaultValue={4} onChange={onChange}><Input /></NumberField>
        </ResponsiveDialog.Body>
      </ResponsiveDialog>
    );
    const field = await screen.findByRole("textbox", { name: "Servings" });
    await userEvent.clear(field);
    await userEvent.type(field, "36");
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    expect(onChange).toHaveBeenCalledWith(36);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("can name the dialog without drawing its title", async () => {
    render(
      <ResponsiveDialog isOpen onOpenChange={vi.fn()} title="Green curry" isTitleHidden>
        <ResponsiveDialog.Body>Rows</ResponsiveDialog.Body>
      </ResponsiveDialog>
    );
    expect(await screen.findByRole("dialog", { name: "Green curry" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Green curry" }).className).toContain("sr-only");
  });
});
