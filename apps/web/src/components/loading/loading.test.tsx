import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { CardGridLoading } from "../lists/cardGrid/cardGridLoading";
import { CardsLoading } from "./cardsLoading";
import { ChipsLoading } from "./chipsLoading";
import { EditListLoading } from "./editListLoading";
import { FormLoading } from "./formLoading";
import { HeaderGridLoading } from "./headerGridLoading";
import { InlineLoading } from "./inlineLoading";
import { NotificationRowsLoading } from "./notificationRowsLoading";
import { PageLoading } from "./pageLoading";
import { PhotoRowsLoading } from "./photoRowsLoading";
import { PlanLoading } from "./planLoading";
import { RecipeLoading } from "./recipeLoading";
import { RowsLoading } from "./rowsLoading";
import { SectionLoading } from "./sectionLoading";
import { SettingCardLoading } from "./settingCardLoading";
import { ShoppingLoading } from "./shoppingLoading";
import { StatTilesLoading } from "./statTilesLoading";
import { SwitchRowsLoading } from "./switchRowsLoading";
import { WorkingState } from "./workingState";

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

  it("starts at the heading of what the server is doing, and tells its text", () => {
    render(<WorkingState title="Restoring" actions={<button>Reload</button>}>Risu restarts.</WorkingState>);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Restoring" }));
    expect(screen.getByRole("status").textContent).toBe("Risu restarts.");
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
    expect(delayed(grid)).toBeNull();
  });

  it("shows the rows of an edit list with or without its new button", () => {
    const { unmount } = render(<EditListLoading count={3} />);
    // Per row a tile, two lines and a pencil, then the new button
    expect(screen.getByRole("status", { name: "Loading" }).querySelectorAll(".skeleton").length).toBe(13);
    unmount();
    render(<EditListLoading count={2} hasNewButton={false} />);
    expect(screen.getByRole("status", { name: "Loading" }).querySelectorAll(".skeleton").length).toBe(8);
  });

  it("shows one placeholder chip per count", () => {
    render(<ChipsLoading count={3} />);
    expect(screen.getByRole("status", { name: "Loading" }).querySelectorAll(".skeleton").length).toBe(3);
  });

  it.each([
    ["the recipe page", () => <RecipeLoading />],
    ["chips", () => <ChipsLoading />],
    ["an edit list", () => <EditListLoading />],
    ["rows", () => <RowsLoading />],
    ["rows with a photo", () => <PhotoRowsLoading />],
    ["the meal plan week", () => <PlanLoading />],
    ["the shopping list", () => <ShoppingLoading />],
    ["a profile", () => <HeaderGridLoading variant="profile" />],
    ["a collection", () => <HeaderGridLoading variant="collection" />],
    ["a form", () => <FormLoading />],
    ["stat tiles", () => <StatTilesLoading />],
    ["menu rows", () => <RowsLoading variant="menu" lead="avatar" lines={2} trailing="chevron" />],
    ["webhook cards", () => <CardsLoading variant="webhook" />],
    ["rule cards", () => <CardsLoading variant="rule" />],
    ["notification rows", () => <NotificationRowsLoading />],
    ["switch rows", () => <SwitchRowsLoading />],
    ["a setting with a button", () => <SettingCardLoading />],
  ])("shows skeletons for %s, named for screen readers and shown right away", (_name, element) => {
    render(element());
    const status = screen.getByRole("status", { name: "Loading" });
    expect(status.querySelectorAll(".skeleton").length).toBeGreaterThan(3);
    expect(delayed(status)).toBeNull();
  });

  it("builds a row from what the real row has before, in and after its text", () => {
    const { unmount } = render(<RowsLoading count={2} lead="avatar" lines={3} trailing="icon-buttons" />);
    const separated = screen.getByRole("status", { name: "Loading" });
    const [row] = separated.querySelectorAll(".list-row");
    // Avatar, title and three lines, two buttons
    expect(row!.querySelectorAll(".skeleton")).toHaveLength(7);
    expect(row!.querySelector(".size-10")).not.toBeNull();
    unmount();

    const { container } = render(<RowsLoading count={3} variant="menu" lines={0} hasTitle={false} trailing="chevron" />);
    const menu = screen.getByRole("status", { name: "Loading" });
    // Menu rows are set in the card with a gap and have no separators
    expect(menu.querySelectorAll(".list-row")).toHaveLength(0);
    expect(menu.querySelector(".card > .flex-col.gap-1.p-1")!.children).toHaveLength(3);
    expect(container.querySelectorAll(".skeleton")).toHaveLength(3);
  });

  it("shows one card per count in the shape of the entry", () => {
    const { unmount } = render(<CardsLoading variant="webhook" count={2} />);
    expect(screen.getByRole("status", { name: "Loading" }).querySelectorAll(".card")).toHaveLength(2);
    unmount();
    render(<CardsLoading variant="rule" count={3} />);
    const rules = screen.getByRole("status", { name: "Loading" });
    expect(rules.querySelectorAll(".card")).toHaveLength(3);
    expect(rules.className).toContain("gap-3");
  });

  it("shows tick boxes and a new button for collections and a stepper for recipes to shop for", () => {
    const { unmount } = render(<PhotoRowsLoading count={2} bordered lead="checkbox" hasNewButton />);
    const collections = screen.getByRole("status", { name: "Loading" });
    expect(collections.querySelectorAll(".list-row")).toHaveLength(2);
    expect(collections.querySelectorAll(".size-10")).toHaveLength(0);
    // Per row a tick box and two lines, then the new button
    expect(collections.querySelectorAll(".skeleton")).toHaveLength(2 * 3 + 1);
    unmount();
    render(<PhotoRowsLoading count={2} bordered hasStepper />);
    expect(screen.getByRole("status", { name: "Loading" }).querySelectorAll(".skeleton")).toHaveLength(2 * 4);
  });

  it("takes the number of rows, fields and tiles", () => {
    const { container } = render(
      <>
        <RowsLoading count={2} />
        <PhotoRowsLoading count={3} bordered />
        <FormLoading fields={2} isCard={false} />
        <StatTilesLoading count={4} />
      </>
    );
    const statuses = screen.getAllByRole("status", { name: "Loading" });
    expect(statuses[0]!.querySelectorAll(".list-row")).toHaveLength(2);
    expect(statuses[1]!.querySelectorAll(".list-row")).toHaveLength(3);
    expect(statuses[1]!.className).toContain("border");
    expect(statuses[2]!.querySelectorAll("input, .card")).toHaveLength(0);
    expect(statuses[2]!.querySelectorAll(".skeleton")).toHaveLength(4);
    expect(statuses[3]!.querySelectorAll(".card")).toHaveLength(4);
    expect(container.querySelectorAll("[role=status]")).toHaveLength(4);
  });

  it("names every spinner in German too", async () => {
    await act(() => i18n.changeLanguage("de"));
    render(
      <>
        <PageLoading />
        <SectionLoading />
        <InlineLoading />
        <RecipeLoading />
        <PlanLoading />
      </>
    );
    expect(screen.getAllByRole("status", { name: "Wird geladen" })).toHaveLength(5);
  });
});
