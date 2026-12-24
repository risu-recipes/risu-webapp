import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SaveToggle } from "./saveToggle";

describe("save toggle", () => {
  it("tells whether it is saved and reports a press", async () => {
    const onToggle = vi.fn();
    render(<SaveToggle isSaved label="Remove Soup from saved" onToggle={onToggle} />);
    const button = screen.getByRole("button", { name: "Remove Soup from saved" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(button);
    expect(onToggle).toHaveBeenCalledOnce();
  });
});
