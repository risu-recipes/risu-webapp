import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChipGroup } from "./chipGroup";

const options = [{ id: "a", label: "Alpha" }, { id: "b", label: "Beta" }, { id: "c", label: "Gamma" }];

describe("chipGroup", () => {
  it("lets any number of chips be on", () => {
    const onChange = vi.fn();
    render(<ChipGroup label="Letters" options={options} value={["a"]} onChange={onChange} />);
    expect(screen.getByRole("toolbar", { name: "Letters" })).toBeTruthy();
    expect(screen.getByText("Letters")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Beta" }));
    expect(onChange).toHaveBeenCalledWith(["a", "b"]);
    fireEvent.click(screen.getByRole("button", { name: "Alpha" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("keeps one chip on in single mode and reports the choice", () => {
    const onChange = vi.fn();
    render(<ChipGroup selectionMode="single" label="Letter" options={options} value="a" onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "Alpha" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Gamma" }));
    expect(onChange).toHaveBeenCalledWith("c");
    fireEvent.click(screen.getByRole("radio", { name: "Alpha" }));
    expect(onChange).not.toHaveBeenCalledWith("");
  });

  it("reports an empty choice when allowed", () => {
    const onChange = vi.fn();
    render(<ChipGroup selectionMode="single" allowEmpty label="Letter" options={options} value="a" onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "Alpha" }));
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("names an icon-only chip and can hide the heading", () => {
    render(<ChipGroup selectionMode="single" isLabelHidden label="Letter" options={[{ id: "a", label: "Alpha", icon: <svg />, isIconOnly: true }]} value="" onChange={() => {}} />);
    expect(screen.getByRole("radio", { name: "Alpha" })).toBeTruthy();
    expect(screen.queryByText("Letter")).toBeNull();
    expect(screen.getByRole("radiogroup", { name: "Letter" })).toBeTruthy();
  });

  it("shows the note under the chips", () => {
    render(<ChipGroup label="Letters" options={options} value={[]} onChange={() => {}} note={<p>Pick some</p>} />);
    expect(screen.getByText("Pick some")).toBeTruthy();
  });
});
