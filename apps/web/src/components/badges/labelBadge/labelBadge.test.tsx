import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LabelBadge } from "./labelBadge";

const label = { id: "l1", text: "To try", color: "mint", icon: "flag", position: 0 } as const;

describe("labelBadge", () => {
  it("shows the text with the label's colour", () => {
    render(<LabelBadge label={label} />);
    expect(screen.getByText("To try").getAttribute("data-tint")).toBe("mint");
  });

  it("names the icon for screen readers when it stands alone", () => {
    render(<LabelBadge iconOnly label={label} />);
    expect(screen.getByRole("img", { name: "To try" })).toBeTruthy();
    expect(screen.queryByText("To try")).toBeNull();
  });
});
