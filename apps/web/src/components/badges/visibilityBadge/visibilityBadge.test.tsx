import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VisibilityBadge } from "./visibilityBadge";

describe("visibilityBadge", () => {
  it("names the visibility next to its icon", () => {
    render(<VisibilityBadge visibility="household" />);
    expect(screen.getByText("Household")).toBeTruthy();
  });

  it("draws private, household and public with different icons", () => {
    const { container } = render(
      <>
        <VisibilityBadge visibility="private" />
        <VisibilityBadge visibility="household" />
        <VisibilityBadge visibility="public" />
      </>
    );
    const icons = [...container.querySelectorAll("svg")].map((icon) => icon.getAttribute("class"));
    expect(new Set(icons).size).toBe(3);
  });

  it("names the icon for screen readers when it stands alone", () => {
    render(<VisibilityBadge iconOnly visibility="private" />);
    expect(screen.getByRole("img", { name: "Private" })).toBeTruthy();
    expect(screen.queryByText("Private")).toBeNull();
  });
});
