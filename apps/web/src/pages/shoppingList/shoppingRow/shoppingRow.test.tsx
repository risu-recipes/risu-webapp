import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ShoppingRow } from "./shoppingRow";

const props = { name: "Garlic", amount: "2 cloves", isChecked: false, itemIds: ["i1", "i2"], onToggle: vi.fn() };

describe("shoppingRow", () => {
  it("toggles when the checkbox control itself is clicked", async () => {
    const onToggle = vi.fn();
    const { container } = render(<ShoppingRow {...props} onToggle={onToggle} />);
    await userEvent.click(container.querySelector("[data-slot=\"checkbox-control\"]") as Element);
    expect(onToggle).toHaveBeenCalledWith(["i1", "i2"], true);
  });

  it("toggles when the name is clicked and unchecks a checked row", async () => {
    const onToggle = vi.fn();
    render(<ShoppingRow {...props} isChecked onToggle={onToggle} />);
    await userEvent.click(screen.getByText("Garlic"));
    expect(onToggle).toHaveBeenCalledWith(["i1", "i2"], false);
  });

  it("shows the amount and the note, and leaves out an empty amount", () => {
    const { rerender } = render(<ShoppingRow {...props} note="from 2 recipes" />);
    expect(screen.getByText("2 cloves")).toBeTruthy();
    expect(screen.getByText("from 2 recipes")).toBeTruthy();
    rerender(<ShoppingRow {...props} amount="" />);
    expect(screen.queryByText("2 cloves")).toBeNull();
  });

  it("does not tick when what stands at its end is pressed", async () => {
    const onToggle = vi.fn();
    const onPress = vi.fn();
    render(<ShoppingRow {...props} onToggle={onToggle} end={<button type="button" onClick={onPress}>More</button>} />);
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: "Garlic 2 cloves" })).toBeTruthy();
  });
});
