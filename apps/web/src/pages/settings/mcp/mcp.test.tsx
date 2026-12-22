import type { PublicInstance } from "@risu/shared/instance";
import type { ConnectedApp } from "@risu/shared/mcpAccess";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testInstance } from "../../../test/instanceFixtures";
import { Mcp } from "./mcp";

const mocks = vi.hoisted(() => ({
  createApiKey: vi.fn(),
  listConnectedApps: vi.fn(),
  updateConnectedApp: vi.fn(),
  disconnectApp: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
  isAdmin: false,
  instance: null as PublicInstance | null,
}));

vi.mock("../../../api/apiKeys", () => ({ createApiKey: mocks.createApiKey }));
vi.mock("../../../api/oauth", () => ({ listConnectedApps: mocks.listConnectedApps, updateConnectedApp: mocks.updateConnectedApp, disconnectApp: mocks.disconnectApp }));
vi.mock("../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ isAdmin: mocks.isAdmin }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const claude: ConnectedApp = {
  id: "g1",
  clientName: "Claude",
  redirectHost: "claude.ai",
  scopes: ["recipes:read", "recipes:write", "shopping_list:read"],
  expiresAt: "2027-12-18T12:00:00.000Z",
  lastUsedAt: null,
  createdAt: "2026-12-18T12:00:00.000Z",
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <Mcp />
    </MemoryRouter>
  );

describe("connect an AI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.instance = testInstance();
    mocks.isAdmin = false;
    mocks.listConnectedApps.mockResolvedValue([]);
  });

  it("shows a hint and no key button when MCP or API keys are turned off", () => {
    for (const off of [{ mcpEnabled: false }, { apiEnabled: false }]) {
      mocks.instance = testInstance(off);
      const { unmount } = renderPage();
      expect(screen.getByText("Your admin turned this off on this server.")).toBeTruthy();
      expect(screen.queryByRole("button", { name: /key/i })).toBeNull();
      unmount();
    }
  });

  it("shows the configured address of the MCP endpoint, not the one of this browser", () => {
    renderPage();
    expect(screen.getByRole("group", { name: "MCP server URL" }).textContent).toContain("https://recipes.example.com/api/v1/mcp");
  });

  it("tells Claude Code to add just the URL, without a key", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Claude Code" }));
    expect(screen.getByLabelText("Claude Code", { selector: "pre" }).textContent).toBe("claude mcp add --transport http risu https://recipes.example.com/api/v1/mcp");
  });

  it("makes a key with the chosen permissions in a sheet and shows the JSON config with it once", async () => {
    mocks.createApiKey.mockResolvedValue({ key: { id: "k1" }, secret: "risu_fresh_secret" });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Other MCP clients" }));
    expect(screen.getByLabelText("Other MCP clients", { selector: "pre" }).textContent).toContain("Bearer risu_...");
    fireEvent.click(screen.getByRole("button", { name: "Create a key for this client" }));
    const sheet = await screen.findByRole("dialog", { name: "New key for a client" });
    fireEvent.click(within(within(sheet).getByRole("radiogroup", { name: "Shopping list" })).getByRole("radio", { name: "Off" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Create key" }));
    const created = await screen.findByRole("dialog", { name: "New key created" });
    expect(within(created).getByLabelText("Other MCP clients", { selector: "pre" }).textContent).toContain("Bearer risu_fresh_secret");
    expect(created.textContent).toContain("You won't see this key again");
    const { scopes, expiresAt } = mocks.createApiKey.mock.calls[0]![0];
    expect(scopes).toContain("recipes:write");
    expect(scopes.some((scope: string) => scope.startsWith("shopping_list"))).toBe(false);
    expect(expiresAt).not.toBeNull();
    fireEvent.click(within(created).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByLabelText("Other MCP clients", { selector: "pre" }).textContent).toContain("Bearer risu_...");
  });

  it("offers no admin permissions for keys to a non-admin", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Other MCP clients" }));
    expect(screen.queryByRole("radiogroup", { name: "Admin area" })).toBeNull();
  });

  it("lists the connected AIs with what they may do and when access ends", async () => {
    mocks.listConnectedApps.mockResolvedValue([claude]);
    renderPage();
    const list = await screen.findByRole("listbox", { name: "Connected AIs" });
    // The list can show before its rows do
    await waitFor(() => expect(list.textContent).toContain("Claude"));
    expect(list.textContent).toContain("Recipes: Read and write");
    expect(list.textContent).toContain("Shopping list: Read");
    expect(list.textContent).toContain("Not used yet");
    expect(list.textContent).toContain("via claude.ai, connected");
  });

  it("says that an AI unused for 180 days is disconnected, once one is connected", async () => {
    mocks.listConnectedApps.mockResolvedValue([claude]);
    renderPage();
    expect(await screen.findByText(/not used for 180 days is disconnected automatically/)).toBeTruthy();
  });

  it("points to the API keys page for keys made for other clients", async () => {
    renderPage();
    const links = screen.getAllByRole("link", { name: "API keys" });
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((link) => link.getAttribute("href") === "/settings/api-keys")).toBe(true);
  });

  it("says that a key for another client is a new API key, with a link to them", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Other MCP clients" }));
    const hint = screen.getByText(/This adds a new key under/);
    expect(hint.textContent).toContain("where you can revoke it");
    expect(within(hint).getByRole("link", { name: "API keys" }).getAttribute("href")).toBe("/settings/api-keys");
  });

  it("keeps \"As before\" meaning never, and then wants an end before adding admin access", async () => {
    mocks.isAdmin = true;
    mocks.listConnectedApps.mockResolvedValue([{ ...claude, expiresAt: null }]);
    renderPage();
    await userEvent.click(await screen.findByRole("option", { name: /Claude/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Gets its codes at claude.ai.")).toBeTruthy();
    fireEvent.click(within(within(dialog).getByRole("radiogroup", { name: "Admin area" })).getByRole("radio", { name: "Read" }));
    expect(within(dialog).getByText("Admin access needs an end date.")).toBeTruthy();
    const save = within(dialog).getByRole("button", { name: "Save" });
    expect(save.hasAttribute("disabled") || save.getAttribute("aria-disabled") === "true").toBe(true);
  });

  it("says when no AI is connected", async () => {
    renderPage();
    expect(await screen.findByText("No AI is connected yet. Add the URL in your AI app to connect one.")).toBeTruthy();
    expect(screen.queryByText(/180 days/)).toBeNull();
  });

  it("changes what a connected AI may do without connecting it again", async () => {
    mocks.listConnectedApps.mockResolvedValue([claude]);
    mocks.updateConnectedApp.mockResolvedValue({ ...claude, scopes: ["shopping_list:read"] });
    renderPage();
    await userEvent.click(await screen.findByRole("option", { name: /Claude/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(within(dialog).getByRole("radiogroup", { name: "Recipes" })).getByRole("radio", { name: "Off" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateConnectedApp).toHaveBeenCalledWith("g1", { scopes: ["shopping_list:read"] }));
    await waitFor(() => expect(mocks.listConnectedApps).toHaveBeenCalledTimes(2));
  });

  it("disconnects a connected AI after asking", async () => {
    mocks.listConnectedApps.mockResolvedValue([claude]);
    mocks.disconnectApp.mockResolvedValue(undefined);
    renderPage();
    await userEvent.click(await screen.findByRole("option", { name: /Claude/ }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Disconnect" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm.textContent).toContain("Claude loses access right away");
    fireEvent.click(within(confirm).getByRole("button", { name: "Disconnect" }));
    await waitFor(() => expect(mocks.disconnectApp).toHaveBeenCalledWith("g1"));
  });

  it("offers to try again when the connected AIs could not be loaded", async () => {
    mocks.listConnectedApps.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([claude]);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("listbox", { name: "Connected AIs" })).toBeTruthy();
  });

  it("lists what the assistant can do, with the admin tools for admins only", () => {
    const { unmount } = renderPage();
    expect(screen.getByRole("list", { name: "What the assistant can do" }).textContent).toContain("Shopping list");
    expect(screen.getByRole("list", { name: "What the assistant can do" }).textContent).not.toContain("Admin area");
    unmount();
    mocks.isAdmin = true;
    renderPage();
    expect(screen.getByRole("list", { name: "What the assistant can do" }).textContent).toContain("Admin area");
  });
});
