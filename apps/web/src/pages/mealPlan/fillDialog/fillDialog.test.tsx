import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FillDialog } from "./fillDialog";

const onFill = vi.fn();

describe("fill dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onFill.mockResolvedValue(true);
  });

  it("fills the empty slots or regenerates", async () => {
    render(<FillDialog range={{ from: "2026-12-16", to: "2026-12-20" }} isPending={false} onFill={onFill} onClose={vi.fn()} />);
    expect(await screen.findByText(/from 16 – 20 Dec/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Fill empty slots" }));
    expect(onFill).toHaveBeenLastCalledWith(false);
    await userEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(onFill).toHaveBeenLastCalledWith(true);
  });

  it("cannot fill days that are past", async () => {
    render(<FillDialog range={null} isPending={false} onFill={onFill} onClose={vi.fn()} />);
    expect((await screen.findByRole("button", { name: "Fill empty slots" })).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(/in the past/)).toBeTruthy();
  });
});
