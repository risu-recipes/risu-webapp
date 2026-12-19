import type { RecipeDraft } from "../../../models/recipe";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TimesSection } from "./timesSection";

const draft = (rating: number | null) => ({ prepTime: 0, cookingTime: 0, difficulty: 0, rating }) as RecipeDraft;

describe("times section", () => {
  it("rates with the shared stars, and tapping the current rating clears it", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<TimesSection recipe={draft(null)} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "4 stars" }));
    expect(onChange).toHaveBeenLastCalledWith({ rating: 4 });

    rerender(<TimesSection recipe={draft(4)} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "4 stars" }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "4 stars" }));
    expect(onChange).toHaveBeenLastCalledWith({ rating: null });
  });
});
