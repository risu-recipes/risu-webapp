import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { DisplayNameField } from "./displayNameField";

const Harness = ({ error = "" }: { error?: string }) => {
  const [value, setValue] = useState("");
  return <DisplayNameField value={value} onChange={setValue} error={error} />;
};

describe("displayNameField", () => {
  it("is a name field that takes what is typed", async () => {
    render(<Harness />);
    const input = screen.getByLabelText("Name");
    expect(input.getAttribute("autocomplete")).toBe("name");
    await userEvent.type(input, "Ada");
    expect((input as HTMLInputElement).value).toBe("Ada");
  });

  it("shows its error", () => {
    render(<Harness error="Name is required" />);
    expect(screen.getByText("Name is required")).toBeTruthy();
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
  });
});
