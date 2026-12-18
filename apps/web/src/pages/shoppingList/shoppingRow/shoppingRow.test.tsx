import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ShoppingRow } from "./shoppingRow";

const props = { name: "Garlic", amount: "2 cloves", isChecked: false, onToggle: vi.fn() };

describe("shoppingRow", () => {
  it("toggles when the checkbox control itself is clicked", async () => {
    const onToggle = vi.fn();
    const { container } = render(<ShoppingRow {...props} onToggle={onToggle} />);
    await userEvent.click(container.querySelector("[data-slot=\"checkbox-control\"]") as Element);
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it("toggles when the name is clicked and unchecks a checked row", async () => {
    const onToggle = vi.fn();
    render(<ShoppingRow {...props} isChecked onToggle={onToggle} />);
    await userEvent.click(screen.getByText("Garlic"));
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it("shows the amount and the note, and leaves out an empty amount", () => {
    const { rerender } = render(<ShoppingRow {...props} note="from 2 recipes" />);
    expect(screen.getByText("2 cloves")).toBeTruthy();
    expect(screen.getByText("from 2 recipes")).toBeTruthy();
    rerender(<ShoppingRow {...props} amount="" />);
    expect(screen.queryByText("2 cloves")).toBeNull();
  });

  it("deletes without toggling", async () => {
    const onToggle = vi.fn();
    const onDelete = vi.fn();
    render(<ShoppingRow {...props} onToggle={onToggle} onDelete={onDelete} deleteLabel="Delete Garlic" />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Garlic" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("has no delete button by default", () => {
    render(<ShoppingRow {...props} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
