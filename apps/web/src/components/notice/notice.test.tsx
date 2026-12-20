import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Notice } from "./notice";

describe("notice", () => {
  it("announces an error as an alert", () => {
    render(<Notice status="danger" title="Oops">It failed</Notice>);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Oops");
    expect(alert.textContent).toContain("It failed");
  });

  it("shows a success and a plain note as a status", () => {
    render(
      <>
        <Notice status="success">Imported 3 ingredients</Notice>
        <Notice>Plain note</Notice>
      </>
    );
    expect(screen.getAllByRole("status")).toHaveLength(2);
    expect(screen.getAllByRole("status")[0]!.className).toContain("alert--success");
  });
});
