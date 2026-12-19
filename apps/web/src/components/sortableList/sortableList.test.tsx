import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../i18n/i18n";
import { dragWithKeyboard, stubSortableLayout } from "../../test/sortableLayout";
import { SortableList } from "./sortableList";

const names = ["Apple", "Banana", "Cherry"];

function renderList(onReorder = vi.fn()) {
  render(
    <SortableList
      items={names}
      getId={(name) => name}
      getName={(name) => name}
      onReorder={onReorder}
      role="list"
      aria-label="Fruit"
      itemRole="listitem"
      renderItem={(name, index, handle) => (
        <div data-index={index}>
          {handle}
          <span>{name}</span>
        </div>
      )}
    />
  );
  return onReorder;
}

describe("sortableList", () => {
  let restore: () => void = () => {};
  beforeEach(() => {
    restore = stubSortableLayout();
  });
  afterEach(() => restore());

  it("gives every row a handle named after it", () => {
    renderList();
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Drag to reorder Apple", "Drag to reorder Banana", "Drag to reorder Cherry"]);
  });

  it("moves a row with the keyboard: Space, arrows, Space", async () => {
    const onReorder = renderList();
    await dragWithKeyboard(screen.getByRole("button", { name: "Drag to reorder Apple" }), 1);
    await waitFor(() => expect(onReorder).toHaveBeenCalledWith(0, 1));
  });

  it("announces the move to a screen reader", async () => {
    renderList();
    await dragWithKeyboard(screen.getByRole("button", { name: "Drag to reorder Apple" }), 1);
    await waitFor(() => expect(document.querySelector("[role=status]")?.textContent).toBe("Dropped Apple at position 2 of 3."));
  });

  it("names the handles and announces in German, with du", async () => {
    await i18n.changeLanguage("de");
    try {
      renderList();
      await dragWithKeyboard(screen.getByRole("button", { name: "Apple zum Umsortieren ziehen" }), 1);
      await waitFor(() => expect(document.querySelector("[role=status]")?.textContent).toBe("Apple auf Position 2 von 3 abgelegt."));
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("does not report a drop that was cancelled", async () => {
    const onReorder = renderList();
    screen.getByRole("button", { name: "Drag to reorder Banana" }).focus();
    await userEvent.keyboard(" ");
    await new Promise((resolve) => setTimeout(resolve, 20));
    await userEvent.keyboard("{Escape}");
    expect(onReorder).not.toHaveBeenCalled();
    expect(document.querySelector("[role=status]")?.textContent).toBe("Moving Banana was cancelled. It is back at position 2 of 3.");
  });

  it("keeps the dropped order while a slow save runs, and goes back when it fails", async () => {
    let finish: (done: boolean) => void = () => undefined;
    const onReorder = vi.fn(() => new Promise<boolean>((resolve) => {
      finish = resolve;
    }));
    renderList(onReorder);
    await dragWithKeyboard(screen.getByRole("button", { name: "Drag to reorder Apple" }), 1);
    await waitFor(() => expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Banana", "Apple", "Cherry"]));
    finish(false);
    await waitFor(() => expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(names));
  });
});
