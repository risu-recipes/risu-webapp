import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EditList } from "./editList";

const items = [
  { id: "a", name: "Soup", description: "2 recipes", icon: <span data-testid="icon-a" />, editLabel: "Edit Soup" },
  { id: "b", name: "Quick", icon: <span data-testid="icon-b" />, editLabel: "Edit Quick" },
];

const renderList = () => {
  const onSelect = vi.fn();
  const onNew = vi.fn();
  render(<EditList label="Things" items={items} onSelect={onSelect} newLabel="New thing" onNew={onNew} />);
  return { onSelect, onNew };
};

describe("edit list", () => {
  it("shows a row per entry with its icon, name, optional description and edit pencil", () => {
    renderList();
    const rows = within(screen.getByRole("listbox", { name: "Things" })).getAllByRole("option");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByTestId("icon-a")).toBeTruthy();
    expect(within(rows[0]).getByText("2 recipes")).toBeTruthy();
    expect(within(rows[0]).getByRole("img", { name: "Edit Soup" })).toBeTruthy();
    expect(rows[1].textContent).toBe("Quick");
    expect(within(rows[1]).getByRole("img", { name: "Edit Quick" })).toBeTruthy();
  });

  it("opens an entry and adds a new one", async () => {
    const { onSelect, onNew } = renderList();
    await userEvent.click(screen.getByRole("option", { name: /Quick/ }));
    expect(onSelect).toHaveBeenCalledWith("b");
    await userEvent.click(screen.getByRole("button", { name: "New thing" }));
    expect(onNew).toHaveBeenCalled();
  });

  it("has no add button when the entries come from elsewhere", () => {
    render(<EditList label="Things" items={items} onSelect={vi.fn()} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
