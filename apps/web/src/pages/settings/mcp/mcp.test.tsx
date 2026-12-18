import type { PublicInstance } from "@risu/shared/instance";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testInstance } from "../../../test/instanceFixtures";
import { Mcp } from "./mcp";

const mocks = vi.hoisted(() => ({ createApiKey: vi.fn(), toast: { success: vi.fn(), danger: vi.fn() }, isAdmin: false, instance: null as PublicInstance | null }));

vi.mock("../../../api/apiKeys", () => ({ createApiKey: mocks.createApiKey }));
vi.mock("../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ isAdmin: mocks.isAdmin }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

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

  it("shows the address of the MCP endpoint on this server", () => {
    renderPage();
    expect(screen.getByRole("group", { name: "MCP server URL" }).textContent).toContain(`${window.location.origin}/api/v1/mcp`);
  });

  it("shows the client snippets with a placeholder until a key is made", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Claude Code" }));
    expect(screen.getByText(/^claude mcp add/).textContent).toBe(`claude mcp add --transport http risu ${window.location.origin}/api/v1/mcp --header "Authorization: Bearer risu_..."`);
  });

  it("makes a key for the client and fills it into the snippets", async () => {
    mocks.createApiKey.mockResolvedValue({ key: { id: "k1" }, secret: "risu_fresh_secret" });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Claude Code" }));
    fireEvent.click(screen.getByRole("button", { name: "Create a key for this client" }));
    await waitFor(() => expect(screen.getByText(/^claude mcp add/).textContent).toContain("Bearer risu_fresh_secret"));
    expect(screen.getByRole("region", { name: "New key created" }).textContent).toContain("risu_fresh_secret");
  });

  it("lists what the assistant can do", () => {
    renderPage();
    expect(screen.getByRole("list", { name: "What the assistant can do" }).textContent).toContain("Shopping list");
  });
  it("lists the admin tools for admins only", () => {
    renderPage();
    expect(screen.getByRole("list", { name: "What the assistant can do" }).textContent).not.toContain("Admin area");
  });

  it("shows the admin tools to an admin", () => {
    mocks.isAdmin = true;
    renderPage();
    expect(screen.getByRole("list", { name: "What the assistant can do" }).textContent).toContain("Admin area");
    mocks.isAdmin = false;
  });
});
