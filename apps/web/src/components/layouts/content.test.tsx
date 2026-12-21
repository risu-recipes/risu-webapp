import { render, screen } from "@testing-library/react";
import { Bell } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { testInstance } from "../../test/instanceFixtures";
import { PageState } from "../pageState/pageState";
import { Content } from "./content";

vi.mock("../../hooks/useInstance", () => ({ useInstance: () => ({ instance: testInstance({ version: "1.0.0" }), isLoading: false, isError: false }) }));

describe("content", () => {
  it("ends with the page footer after the content when asked to", () => {
    render(<Content pageFooter><p>List</p></Content>);
    expect(screen.getByText("1.0.0")).toBeTruthy();
    const footer = screen.getByTestId("page-footer");
    expect(screen.getByText("List").compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the page above the footer at least a screen tall, so the footer only shows on scrolling down", () => {
    render(<Content pageFooter className="gap-6"><p>List</p></Content>);
    const body = screen.getByTestId("page-body");
    expect(body.classList.contains("min-h-screen")).toBe(true);
    expect(body.classList.contains("gap-6")).toBe(true);
    expect(body.contains(screen.getByText("List"))).toBe(true);
    expect(body.contains(screen.getByTestId("page-footer"))).toBe(false);
  });

  it("keeps an empty state at its own height there, so what follows it stays on the first screen", () => {
    render(<Content pageFooter><PageState icon={Bell} title="Nothing here">Text</PageState><p>Hint below</p></Content>);
    const body = screen.getByTestId("page-body");
    expect(body.className).toContain("[&_.page-state]:flex-none");
    expect(body.contains(screen.getByRole("heading", { name: "Nothing here" }))).toBe(true);
  });

  it("has none by default (sheets, flows)", () => {
    render(<Content><p>List</p></Content>);
    expect(screen.queryByTestId("page-footer")).toBeNull();
    expect(screen.queryByTestId("page-body")).toBeNull();
  });
});
