import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Section } from "./section";

describe("section", () => {
  it("has its label as a heading, one level lower in a sheet", () => {
    const { rerender } = render(<Section label="Members">Anna</Section>);
    expect(screen.getByRole("heading", { level: 2, name: "Members" })).toBeTruthy();
    expect(screen.getByText("Anna")).toBeTruthy();
    rerender(<Section label="Members" level={3}>Anna</Section>);
    expect(screen.getByRole("heading", { level: 3, name: "Members" })).toBeTruthy();
  });
});
