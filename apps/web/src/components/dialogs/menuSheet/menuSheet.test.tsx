import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MenuSheet } from "./menuSheet";

const open = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Options for Soup" }));
  return within(await screen.findByRole("dialog"));
};

describe("menu sheet", () => {
  it("opens a sheet with links and actions, the red ones in a card of their own", async () => {
    render(
      <MenuSheet
        label="Options for Soup"
        title="Soup"
        items={[
          { id: "delete", title: "Delete", icon: null, isDanger: true, onPress: vi.fn() },
          { id: "rules", title: "Rules", icon: null, href: "/rules" },
          { id: "up", title: "Move up", icon: null, isDisabled: true, onPress: vi.fn() },
        ]}
      />
    );
    const sheet = await open();
    expect(sheet.getByRole("heading", { name: "Soup" }).className).not.toContain("sr-only");
    expect(within(sheet.getByRole("listbox", { name: "Options for Soup" })).getAllByRole("option").map((row) => row.textContent)).toEqual(["Rules", "Move up"]);
    expect(sheet.getByRole("option", { name: "Rules" }).getAttribute("href")).toBe("/rules");
    expect(sheet.getByRole("option", { name: "Move up" }).getAttribute("aria-disabled")).toBe("true");
    expect(within(sheet.getByRole("listbox", { name: "Delete" })).getAllByRole("option")).toHaveLength(1);
  });

  it("shows what else belongs to it above the rows and stays open while that is used", async () => {
    render(<MenuSheet label="Options for Soup" items={[{ id: "rules", title: "Rules", icon: null, href: "/rules" }]}><button type="button">Toggle</button></MenuSheet>);
    const sheet = await open();
    const toggle = sheet.getByRole("button", { name: "Toggle" });
    expect(toggle.compareDocumentPosition(sheet.getByRole("listbox")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(toggle);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("closes and then does what was chosen, and its heading is hidden without a title", async () => {
    const onPress = vi.fn();
    render(<MenuSheet label="Options for Soup" items={[{ id: "fill", title: "Fill now", icon: null, onPress }]} />);
    const sheet = await open();
    expect(sheet.getByRole("heading", { name: "Options for Soup" }).className).toContain("sr-only");
    await userEvent.click(sheet.getByRole("option", { name: "Fill now" }));
    expect(onPress).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
