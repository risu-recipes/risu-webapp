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

  it("lists the labels as given, without buttons to move them", () => {
    renderPage();
    const items = within(screen.getByRole("list", { name: "Labels" })).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual(["Needs work", "New", "To try"]);
    expect(screen.queryByRole("button", { name: /Move/ })).toBeNull();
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

  it("edits a label", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit To try" }));
    const dialog = await screen.findByRole("dialog");
    expect((within(dialog).getByRole("textbox", { name: /Text/ }) as HTMLInputElement).value).toBe("To try");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(mocks.state.save).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }), { text: "To try", color: "sky", icon: "flag" });
  });

  it("asks before deleting a label", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit To try" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByText("Delete “To try”?")).toBeTruthy();
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.state.remove).toHaveBeenCalledWith(expect.objectContaining({ id: "b" })));
  });
});
