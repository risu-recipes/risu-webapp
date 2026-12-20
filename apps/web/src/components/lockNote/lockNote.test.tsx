import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LockNote } from "./lockNote";

describe("lockNote", () => {
  it("shows the text next to a hidden lock icon", () => {
    const { container } = render(<LockNote>Private recipes stay private.</LockNote>);
    expect(screen.getByText("Private recipes stay private.")).toBeTruthy();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
});
