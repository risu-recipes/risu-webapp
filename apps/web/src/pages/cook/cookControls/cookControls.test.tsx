import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CookControls } from "./cookControls";

describe("cookControls", () => {
  it("goes back and forward, and names the last step's button Finish", async () => {
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    const { rerender } = render(<CookControls isFirst={false} isLast={false} onPrevious={onPrevious} onNext={onNext} />);
    await userEvent.click(screen.getByRole("button", { name: "Previous step" }));
    await userEvent.click(screen.getByRole("button", { name: "Next step" }));
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
    rerender(<CookControls isFirst isLast onPrevious={onPrevious} onNext={onNext} />);
    expect(screen.getByRole("button", { name: "Previous step" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Finish" })).toBeTruthy();
  });
});
