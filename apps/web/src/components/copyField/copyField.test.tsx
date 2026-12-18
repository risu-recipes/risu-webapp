import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CopyField } from "./copyField";

const mocks = vi.hoisted(() => ({ copyText: vi.fn() }));

vi.mock("../../utils/clipboard", () => ({ copyText: mocks.copyText }));

describe("copyField", () => {
  it("shows the value and copies it", () => {
    const messages = { success: "Copied", failure: "Not copied" };
    render(<CopyField value="https://x/reset" label="Reset link" copyLabel="Copy" messages={messages} />);
    expect(screen.getByText("https://x/reset")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(mocks.copyText).toHaveBeenCalledWith("https://x/reset", messages);
  });
});
