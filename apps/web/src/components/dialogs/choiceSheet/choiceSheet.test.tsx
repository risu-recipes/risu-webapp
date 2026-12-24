import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChoiceSheet } from "./choiceSheet";

const options = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark", description: "Easy on the eyes" },
] as const;

const renderSheet = (onChange = vi.fn(), onOpenChange = vi.fn()) => {
  render(<ChoiceSheet isOpen onOpenChange={onOpenChange} title="Theme" options={[...options]} value="system" onChange={onChange} />);
  return { onChange, onOpenChange };
};

describe("choice sheet", () => {
  it("marks the current choice and shows a description where an option has one", async () => {
    renderSheet();
    const list = await screen.findByRole("listbox", { name: "Theme" });
    expect(list).toBeTruthy();
    expect(screen.getByRole("option", { name: "System" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("option", { name: /^Dark/ }).textContent).toContain("Easy on the eyes");
  });

  it("marks nothing while nothing is chosen yet", async () => {
    render(<ChoiceSheet isOpen onOpenChange={vi.fn()} title="Theme" options={[...options]} value={null} onChange={vi.fn()} />);
    await screen.findByRole("listbox", { name: "Theme" });
    expect(screen.queryByRole("option", { selected: true })).toBeNull();
  });

  it("chooses with one tap and closes", async () => {
    const { onChange, onOpenChange } = renderSheet();
    await userEvent.click(await screen.findByRole("option", { name: /^Dark/ }));
    expect(onChange).toHaveBeenCalledWith("dark");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("only closes when the current choice is tapped again", async () => {
    const { onChange, onOpenChange } = renderSheet();
    await userEvent.click(await screen.findByRole("option", { name: "System" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
