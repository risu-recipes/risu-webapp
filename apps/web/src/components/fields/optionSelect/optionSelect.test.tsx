import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { OptionSelect } from "./optionSelect";

const options = [{ id: "7", label: "7 days" }, { id: "30", label: "30 days" }];

describe("optionSelect", () => {
  it("shows the chosen option under its label and hands out the id of another one", async () => {
    const onChange = vi.fn();
    render(<OptionSelect label="Expires" options={options} value="7" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /7 days.*Expires|Expires.*7 days/ }));
    await userEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: "30 days" }));
    expect(onChange).toHaveBeenCalledWith("30");
  });

  it("shows an error", () => {
    render(<OptionSelect label="Expires" options={options} value="7" onChange={() => {}} error="Choose another time" />);
    expect(screen.getByText("Choose another time")).toBeTruthy();
  });
});
