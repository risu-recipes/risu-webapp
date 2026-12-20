import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SectionError } from "./sectionError";

describe("sectionError", () => {
  it("shows the message and retries", async () => {
    const onRetry = vi.fn();
    render(<SectionError message="The links could not be loaded." onRetry={onRetry} />);
    expect(screen.getByText("The links could not be loaded.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("has a general text when none is given", () => {
    render(<SectionError onRetry={() => {}} variant="plain" />);
    expect(screen.getByText(/could not be loaded/)).toBeTruthy();
  });
});
