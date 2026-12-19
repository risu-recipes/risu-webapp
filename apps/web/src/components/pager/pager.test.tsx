import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Pager } from "./pager";

describe("pager", () => {
  it("steps between pages and says where we are", async () => {
    const onPage = vi.fn();
    render(<Pager page={1} pages={3} onPage={onPage} />);
    expect(screen.getByText("Page 1 of 3")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Previous" }).hasAttribute("disabled")).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onPage).toHaveBeenCalledWith(2);
  });

  it("cannot go past the last page", () => {
    render(<Pager page={3} pages={3} onPage={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Next" }).hasAttribute("disabled")).toBe(true);
  });

  it("shows nothing when everything fits on one page", () => {
    const { container } = render(<Pager page={1} pages={1} onPage={vi.fn()} />);
    expect(container.textContent).toBe("");
  });
});
