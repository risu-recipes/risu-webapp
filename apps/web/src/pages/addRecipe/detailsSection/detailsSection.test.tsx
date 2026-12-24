import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DetailsSection } from "./detailsSection";

const details = (patch: Partial<Parameters<typeof DetailsSection>[0]> = {}) => ({ language: "en", rating: null, sources: [], hasProblem: false, onChange: vi.fn(), ...patch });
const toggle = () => screen.getByRole("button", { name: /More details/ });

describe("more details", () => {
  it("is closed at first and opens on a tap", async () => {
    render(<DetailsSection {...details()} />);
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: "Add source" })).toBeNull();
    await userEvent.click(toggle());
    expect(screen.getByRole("button", { name: "Add source" })).toBeTruthy();
    expect(screen.getByText("Rating")).toBeTruthy();
  });

  it("opens by itself when a refused save found something in it", () => {
    const { rerender } = render(<DetailsSection {...details()} />);
    rerender(<DetailsSection {...details({ hasProblem: true })} />);
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
  });

  it("rates with the shared stars, and tapping the current rating clears it", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<DetailsSection {...details({ onChange })} />);
    await userEvent.click(toggle());
    await userEvent.click(screen.getByRole("button", { name: "4 stars" }));
    expect(onChange).toHaveBeenLastCalledWith({ rating: 4 });

    rerender(<DetailsSection {...details({ onChange, rating: 4 })} />);
    expect(screen.getByRole("button", { name: "4 stars" }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "4 stars" }));
    expect(onChange).toHaveBeenLastCalledWith({ rating: null });
  });

  it("adds, changes and removes sources", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<DetailsSection {...details({ onChange })} />);
    await userEvent.click(toggle());
    await userEvent.click(screen.getByRole("button", { name: "Add source" }));
    expect(onChange).toHaveBeenLastCalledWith({ sources: [{ name: "", url: "" }] });
    rerender(<DetailsSection {...details({ onChange, sources: [{ name: "", url: "" }] })} />);
    await userEvent.type(screen.getByLabelText("Name"), "A");
    expect(onChange).toHaveBeenLastCalledWith({ sources: [{ name: "A", url: "" }] });
    await userEvent.click(screen.getByRole("button", { name: "Remove source" }));
    expect(onChange).toHaveBeenLastCalledWith({ sources: [] });
  });
});
