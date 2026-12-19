import { fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vitest";
import { useBlurOnScroll } from "./useBlurOnScroll";

const Page = () => {
  const ref = useRef<HTMLDivElement>(null);
  useBlurOnScroll(ref);
  return (
    <>
      <div ref={ref}>
        <input aria-label="Search" />
      </div>
      <input aria-label="Other" />
      <ul aria-label="List">
        <li>Soup</li>
      </ul>
    </>
  );
};

describe("useBlurOnScroll", () => {
  it("takes the focus from the field when the page is dragged", () => {
    render(<Page />);
    const search = screen.getByRole("textbox", { name: "Search" });
    search.focus();
    fireEvent.touchMove(screen.getByRole("list", { name: "List" }));
    expect(document.activeElement).not.toBe(search);
  });

  it("keeps the focus while dragging inside the field", () => {
    render(<Page />);
    const search = screen.getByRole("textbox", { name: "Search" });
    search.focus();
    fireEvent.touchMove(search);
    expect(document.activeElement).toBe(search);
  });

  it("leaves fields outside alone", () => {
    render(<Page />);
    const other = screen.getByRole("textbox", { name: "Other" });
    other.focus();
    fireEvent.touchMove(screen.getByRole("list", { name: "List" }));
    expect(document.activeElement).toBe(other);
  });

  it("keeps the focus when nothing is dragged", () => {
    render(<Page />);
    const search = screen.getByRole("textbox", { name: "Search" });
    search.focus();
    fireEvent.scroll(window);
    expect(document.activeElement).toBe(search);
  });
});
