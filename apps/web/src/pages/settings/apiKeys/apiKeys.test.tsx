import type { PublicInstance } from "@risu/shared/instance";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testInstance } from "@/test/instanceFixtures";
import { ApiKeys } from "./apiKeys";

const mocks = vi.hoisted(() => ({
  listApiKeys: vi.fn(),
  createApiKey: vi.fn(),
  revokeApiKey: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
  instance: null as PublicInstance | null,
  isAdmin: false,
}));

vi.mock("@/api/apiKeys", () => ({ listApiKeys: mocks.listApiKeys, createApiKey: mocks.createApiKey, revokeApiKey: mocks.revokeApiKey }));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ isAdmin: mocks.isAdmin }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const key = (overrides = {}) => ({
  id: "k1",
  name: "Home Assistant",
  prefix: "risu_4f2a9c1d",
  scopes: ["recipes:read", "shopping_list:write"],
  expiresAt: null,
  lastUsedAt: null,
  createdAt: "2026-11-02T10:00:00.000Z",
  ...overrides,
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <ApiKeys />
    </MemoryRouter>
  );

describe("api keys", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listApiKeys.mockResolvedValue([key()]);
    mocks.instance = testInstance();
    mocks.isAdmin = false;
  });

  it("shows a hint instead of the keys when the server has API keys turned off", () => {
    mocks.instance = testInstance({ apiEnabled: false });
    renderPage();
    expect(screen.getByText("Your admin turned this off on this server.")).toBeTruthy();
    expect(screen.queryByText("Your keys")).toBeNull();
    expect(mocks.listApiKeys).not.toHaveBeenCalled();
  });

  it("lists the keys with their start, permissions and usage", async () => {
    renderPage();
    const list = await screen.findByRole("list", { name: "Your keys" });
    expect(list.textContent).toContain("Home Assistant");
    expect(list.textContent).toContain("risu_4f2a9c1d…");
    expect(list.textContent).toContain("Recipes: Read, Shopping list: Edit");
    expect(list.textContent).toContain("never used");
  });

  const openSheet = async () => {
    await screen.findByRole("list", { name: "Your keys" });
    fireEvent.click(screen.getByRole("button", { name: "New key" }));
    return screen.findByRole("dialog", { name: "New key" });
  };

  it("creates a key in a sheet with the chosen permissions and shows the secret once in the same sheet", async () => {
    mocks.createApiKey.mockResolvedValue({ key: key({ id: "k2", name: "Script" }), secret: "risu_the_secret_value" });
    renderPage();
    const sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Key name"), { target: { value: "Script" } });
    fireEvent.click(within(within(sheet).getByRole("radiogroup", { name: "Recipes" })).getByRole("radio", { name: "Edit" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Create key" }));
    const created = await screen.findByRole("dialog", { name: "New key created" });
    expect(created.textContent).toContain("risu_the_secret_value");
    expect(created.textContent).toContain("You won't see this key again");
    expect(within(created).queryByLabelText("Key name")).toBeNull();
    expect(mocks.createApiKey).toHaveBeenCalledWith({
      name: "Script",
      scopes: ["recipes:read", "recipes:write", "meal_plan:read", "shopping_list:read", "household:read", "notifications:read", "profile:read"],
      expiresAt: null,
    });
    // Neither Escape nor a tap beside the sheet takes the secret away
    fireEvent.keyDown(created, { key: "Escape" });
    await userEvent.click(document.querySelector("[data-slot$=backdrop]")!);
    expect(within(created).getByText("risu_the_secret_value")).toBeTruthy();
    fireEvent.click(within(created).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText("risu_the_secret_value")).toBeNull();
  });

  it("has no inline form on the page", async () => {
    renderPage();
    await screen.findByRole("list", { name: "Your keys" });
    expect(screen.queryByLabelText("Key name")).toBeNull();
  });

  it("asks for a name and a permission before creating", async () => {
    renderPage();
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole("button", { name: "Create key" }));
    expect(await within(sheet).findByText("Give the key a name.")).toBeTruthy();
    expect(mocks.createApiKey).not.toHaveBeenCalled();
    for (const area of ["Recipes", "Meal plan", "Shopping list", "Household", "Notifications", "Profile"]) {
      fireEvent.click(within(within(sheet).getByRole("radiogroup", { name: area })).getByRole("radio", { name: "Off" }));
    }
    expect(within(sheet).getByText("Turn on at least one area.")).toBeTruthy();
    const submit = within(sheet).getByRole("button", { name: "Create key" });
    expect(submit.hasAttribute("disabled") || submit.getAttribute("aria-disabled") === "true").toBe(true);
  });

  it("closes the sheet without making a key on Cancel", async () => {
    renderPage();
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.createApiKey).not.toHaveBeenCalled();
  });

  it("offers the admin area only to admins, and wants an end for it", async () => {
    const { unmount } = renderPage();
    let sheet = await openSheet();
    expect(within(sheet).queryByRole("radiogroup", { name: "Admin area" })).toBeNull();
    expect(within(sheet).getByRole("radiogroup", { name: "Share links" })).toBeTruthy();
    unmount();
    mocks.isAdmin = true;
    renderPage();
    sheet = await openSheet();
    fireEvent.click(within(within(sheet).getByRole("radiogroup", { name: "Admin area" })).getByRole("radio", { name: "Read" }));
    expect(within(sheet).getByText("Admin access needs an end date.")).toBeTruthy();
  });

  it("revokes a key after asking", async () => {
    mocks.revokeApiKey.mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Revoke Home Assistant" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Revoke Home Assistant?" });
    expect(dialog.textContent).toContain("stop working right away");
    expect(mocks.revokeApiKey).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Revoke" }));
    await waitFor(() => expect(mocks.revokeApiKey).toHaveBeenCalledWith("k1"));
    await waitFor(() => expect(mocks.listApiKeys).toHaveBeenCalledTimes(2));
  });

  it("keeps the key when the question is cancelled", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Revoke Home Assistant" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.revokeApiKey).not.toHaveBeenCalled();
  });

  it("says so without keys", async () => {
    mocks.listApiKeys.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText("You have no keys yet.")).toBeTruthy();
  });
});
