import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "../../i18n/i18n";
import { CardGridLoading } from "../cardGrid/cardGridLoading";
import { InlineLoading } from "./inlineLoading";
import { PageLoading } from "./pageLoading";
import { SectionLoading } from "./sectionLoading";

const delayed = (element: HTMLElement) => element.closest(".loading-delay");

describe("loading indicators", () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage("en"));
  });

  it("fills the page with a large spinner and a cooking hint", () => {
    render(<PageLoading />);
    const spinner = screen.getByRole("status", { name: "Loading" });
    expect(spinner.className).toContain("spinner--lg");
    const hints = i18n.t("loadingMessages", { returnObjects: true });
    expect(hints).toContain(screen.getByText(/\.\.\.$/).textContent);
    expect(delayed(spinner)).not.toBeNull();
  });

  it("takes the place of a section with a medium spinner", () => {
    const { container } = render(<SectionLoading />);
    const spinner = screen.getByRole("status", { name: "Loading" });
    expect(spinner.className).not.toMatch(/spinner--(sm|lg)/);
    expect(container.firstElementChild?.className).toContain("section-loading");
    expect(delayed(spinner)).not.toBeNull();
  });

  it("shows a small spinner in the text colour inline", () => {
    render(<p>Saving <InlineLoading /></p>);
    const spinner = screen.getByRole("status", { name: "Loading" });
    expect(spinner.className).toContain("spinner--sm");
    expect(spinner.className).toContain("spinner--current");
    expect(delayed(spinner)).not.toBeNull();
  });

  it("shows placeholder cards in a card grid, named for screen readers", () => {
    render(<CardGridLoading count={4} />);
    const grid = screen.getByRole("status", { name: "Loading" });
    expect(grid.querySelectorAll(".skeleton").length).toBe(12);
    expect(delayed(grid)).not.toBeNull();
  });

  it("names every spinner in German too", async () => {
    await act(() => i18n.changeLanguage("de"));
    render(
      <>
        <PageLoading />
        <SectionLoading />
        <InlineLoading />
      </>
    );
    expect(screen.getAllByRole("status", { name: "Wird geladen" })).toHaveLength(3);
  });
});
