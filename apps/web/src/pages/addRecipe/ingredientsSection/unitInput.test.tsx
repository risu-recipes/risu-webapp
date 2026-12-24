import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { matchingUnits, UnitInput } from "./unitInput";

const Harness = ({ onEnter = vi.fn() }: { onEnter?: () => void }) => {
  const [unit, setUnit] = useState("");
  return (
    <>
      <UnitInput label="Unit" placeholder="Unit" value={unit} onChange={setUnit} onEnter={(e) => e.key === "Enter" && onEnter()} />
      <output data-testid="value">{unit}</output>
    </>
  );
};

const field = () => screen.getByRole("combobox", { name: "Unit" }) as HTMLInputElement;

describe("unitInput", () => {
  it("has no arrow button and opens the units on focus", async () => {
    render(<Harness />);
    expect(screen.queryByRole("button")).toBeNull();
    await userEvent.click(field());
    expect((await screen.findAllByRole("option")).length).toBeGreaterThan(3);
  });

  it("filters while typing, case-insensitively, and picks with the keyboard", async () => {
    render(<Harness />);
    await userEvent.click(field());
    const all = (await screen.findAllByRole("option")).length;
    await userEvent.keyboard("T");
    const shown = screen.getAllByRole("option");
    expect(shown.length).toBeLessThan(all);
    for (const option of shown) expect(option.textContent?.toLowerCase()).toContain("t");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByTestId("value").textContent).toBe(shown[0].textContent);
  });

  it("lists the units starting with the typed text first", () => {
    const startsWith = (text: string, query: string) => text.toLowerCase().startsWith(query.toLowerCase());
    const contains = (text: string, query: string) => text.toLowerCase().includes(query.toLowerCase());
    expect(matchingUnits(["mg", "g", "kg", "gallon", "sprig", "ml"], "G", startsWith, contains)).toEqual(["g", "gallon", "mg", "kg", "sprig"]);
    expect(matchingUnits(["mg", "g"], "", startsWith, contains)).toEqual(["mg", "g"]);
  });

  it("picks a unit by tap", async () => {
    render(<Harness />);
    await userEvent.click(field());
    const option = (await screen.findAllByRole("option"))[1];
    await userEvent.click(option);
    expect(screen.getByTestId("value").textContent).toBe(option.textContent);
  });

  it("keeps free text", async () => {
    render(<Harness />);
    await userEvent.type(field(), "knob of");
    await userEvent.tab();
    expect(screen.getByTestId("value").textContent).toBe("knob of");
  });

  it("passes Enter on, unless a unit of the list was reached with the arrow keys", async () => {
    const onEnter = vi.fn();
    render(<Harness onEnter={onEnter} />);
    await userEvent.type(field(), "ml{Enter}");
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("value").textContent).toBe("ml");
    await userEvent.clear(field());
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(onEnter).toHaveBeenCalledTimes(1);
  });
});
