import type { Label } from "@risu/shared/label";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LabelOptions } from "./labelOptions";

const labels: Label[] = [
  { id: "a", text: "Quick", color: "sky", icon: "flag" },
  { id: "b", text: "Party", color: "coral", icon: "heart" },
];

describe("label options", () => {
  it("tints each chip with the label's colour", () => {
    render(<LabelOptions title="Labels" labels={labels} value={["b"]} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Quick" }).getAttribute("data-tint")).toBe("sky");
    const party = screen.getByRole("button", { name: "Party" });
    expect(party.getAttribute("data-tint")).toBe("coral");
    expect(party.classList.contains("tint-chip")).toBe(true);
    expect(["light", "dark"]).toContain(party.getAttribute("data-ink"));
  });

  it("keeps the colours in one line as well", () => {
    render(<LabelOptions title="Labels" isOneLine labels={labels} value={[]} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Quick" }).getAttribute("data-tint")).toBe("sky");
  });
});
