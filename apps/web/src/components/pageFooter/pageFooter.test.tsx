import type { PublicInstance } from "@risu/shared/instance";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testInstance } from "../../test/instanceFixtures";
import { PageFooter } from "./pageFooter";

const mocks = vi.hoisted(() => ({ instance: null as PublicInstance | null }));

vi.mock("../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: mocks.instance === null, isError: false }) }));

describe("page footer", () => {
  beforeEach(() => {
    mocks.instance = testInstance({ version: "1.2.3" });
  });

  it("shows the decorative logo, the name and the version", () => {
    const { container } = render(<PageFooter />);
    const logo = container.querySelector("img");
    expect(logo?.getAttribute("src")).toBe("/logo.svg");
    expect(logo?.getAttribute("alt")).toBe("");
    expect(screen.getByText("Risu")).toBeTruthy();
    expect(screen.getByText("1.2.3")).toBeTruthy();
  });

  it("leaves the version out until the instance info has loaded", () => {
    mocks.instance = null;
    const { container } = render(<PageFooter />);
    expect(screen.getByText("Risu")).toBeTruthy();
    expect(container.textContent).toBe("Risu");
  });

  it("is not a landmark and has no interaction", () => {
    const { container } = render(<PageFooter />);
    expect(screen.queryByRole("contentinfo")).toBeNull();
    expect(container.querySelector("a, button")).toBeNull();
  });
});
