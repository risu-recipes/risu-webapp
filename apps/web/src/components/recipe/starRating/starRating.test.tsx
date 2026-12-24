import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StarRating } from "./starRating";

describe("starRating", () => {
  it("gives the tapped number of stars", async () => {
    const onChange = vi.fn();
    render(<StarRating value={null} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "4 stars" }));
    expect(onChange).toHaveBeenCalledWith(4);
  });

  it("shows the current value as pressed", () => {
    render(<StarRating value={2} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "2 stars" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "3 stars" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "1 star" })).toBeTruthy();
  });
});
