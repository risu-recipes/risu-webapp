import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "./segmentedControl";

const options = [{ id: "a", label: "Alpha" }, { id: "b", label: "Beta" }];

describe("segmentedControl", () => {
  it("marks the value and reports another choice", () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Letter" options={options} value="a" onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "Alpha" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Beta" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });
});
