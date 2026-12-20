import type { Label } from "@risu/shared/label";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminLabels } from "./labels";

const mocks = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));

vi.mock("./useAdminLabels", () => ({ useAdminLabels: () => mocks.state }));

const label = (id: string, text: string): Label => ({ id, text, color: "sky", icon: "flag" });

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminLabels />
    </MemoryRouter>
  );

describe("admin labels", () => {
  beforeEach(() => {
    mocks.state = {
      labels: [label("c", "Needs work"), label("a", "New"), label("b", "To try")],
      isLoading: false,
      error: undefined,
      retry: vi.fn(),
      isPending: false,
      save: vi.fn().mockResolvedValue(true),
      remove: vi.fn().mockResolvedValue(true),
    };
  });

  it("lists the labels as given, with their icon on its own, without a tile or move buttons", () => {
    renderPage();
    const items = within(screen.getByRole("listbox", { name: "Labels" })).getAllByRole("option");
    expect(items.map((item) => item.textContent)).toEqual(["Needs work", "New", "To try"]);
    const icon = items[1].querySelector(".list-icon");
    expect(icon?.getAttribute("data-tint")).toBe("sky");
    expect(items[1].querySelector(".tint-tile")).toBeNull();
    expect(screen.queryByRole("button", { name: /Move/ })).toBeNull();
  });

  it("shows the loading spinner while the labels load", () => {
    mocks.state.isLoading = true;
    renderPage();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    expect(screen.queryByRole("listbox", { name: "Labels" })).toBeNull();
  });

  it("creates a label with text, colour and icon", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New label" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Text/ }), "Quick");
    await userEvent.click(within(dialog).getByRole("radio", { name: "Heart" }));
    expect(within(dialog).getAllByText("Quick").length).toBeGreaterThan(0);
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(mocks.state.save).toHaveBeenCalledWith(undefined, { text: "Quick", color: "breakfast", icon: "heart" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("draws the icon picker in the colour chosen in the sheet", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "New label" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("radio", { name: "Heart" }).getAttribute("data-tint")).toBe("breakfast");
    await userEvent.click(within(dialog).getByRole("option", { name: "Sky" }));
    expect(within(dialog).getByRole("radio", { name: "Heart" }).getAttribute("data-tint")).toBe("sky");
  });

  it("edits a label", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("option", { name: /To try/ }));
    const dialog = await screen.findByRole("dialog");
    expect((within(dialog).getByRole("textbox", { name: /Text/ }) as HTMLInputElement).value).toBe("To try");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(mocks.state.save).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }), { text: "To try", color: "sky", icon: "flag" });
  });

  it("asks before deleting a label", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("option", { name: /To try/ }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByText("Delete “To try”?")).toBeTruthy();
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.state.remove).toHaveBeenCalledWith(expect.objectContaining({ id: "b" })));
  });
});
