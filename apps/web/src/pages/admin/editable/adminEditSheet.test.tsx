import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AdminEditSheet } from "./adminEditSheet";

const setup = (props: Partial<Parameters<typeof AdminEditSheet>[0]> = {}) => {
  const handlers = { onSave: vi.fn().mockResolvedValue(true), onClose: vi.fn(), onDelete: vi.fn() };
  render(
    <AdminEditSheet title="Edit it" formId="x-form" isPending={false} saveLabel="Save it" {...handlers} {...props}>
      <input aria-label="Field" />
    </AdminEditSheet>
  );
  return handlers;
};

describe("adminEditSheet", () => {
  it("shows the fields and saves, then closes", async () => {
    const { onSave, onClose } = setup();
    expect(screen.getByRole("heading", { name: "Edit it" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Save it" }));
    expect(onSave).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("stays open when saving did not work", async () => {
    const { onClose } = setup({ onSave: vi.fn().mockResolvedValue(false) });
    await userEvent.click(screen.getByRole("button", { name: "Save it" }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("offers delete only with a label", async () => {
    const { onDelete } = setup({ deleteLabel: "Remove it" });
    await userEvent.click(screen.getByRole("button", { name: "Remove it" }));
    expect(onDelete).toHaveBeenCalled();
  });

  it("has no delete button for a new item", () => {
    setup();
    expect(screen.queryByRole("button", { name: "Remove it" })).toBeNull();
  });
});
