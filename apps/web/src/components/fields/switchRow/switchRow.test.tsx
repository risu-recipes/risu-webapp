import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SwitchRow } from "./switchRow";

describe("switchRow", () => {
  it("is a switch named after its label, with the description as such", async () => {
    const onChange = vi.fn();
    render(<SwitchRow label="Use up ingredients" description="Recipes that share fresh food come first" isSelected={false} onChange={onChange} />);
    const control = screen.getByRole("switch", { name: "Use up ingredients", description: "Recipes that share fresh food come first" });
    await userEvent.click(control);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("cannot be switched while disabled", async () => {
    const onChange = vi.fn();
    render(<SwitchRow label="Use up ingredients" isSelected isDisabled onChange={onChange} />);
    await userEvent.click(screen.getByRole("switch"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
