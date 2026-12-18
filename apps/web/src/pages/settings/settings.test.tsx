import type { PublicInstance } from "@risu/shared/instance";
import type { PublicUser } from "@risu/shared/user";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testInstance } from "../../test/instanceFixtures";
import { Settings } from "./settings";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  isAdmin: false,
  signOut: vi.fn(),
  refresh: vi.fn(),
  updatePreferences: vi.fn(),
  navigate: vi.fn(),
  unread: 0,
  instance: null as PublicInstance | null,
}));

vi.mock("../../contexts/authContext", () => ({
  useAuth: () => ({ user: mocks.user, userLoggedIn: mocks.user !== null, isAdmin: mocks.isAdmin, signOut: mocks.signOut, refresh: mocks.refresh }),
}));
vi.mock("../../hooks/useUnreadNotifications", () => ({ useUnreadNotifications: () => mocks.unread }));
vi.mock("../../api/me", () => ({ updatePreferences: mocks.updatePreferences }));
vi.mock("../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("react-router", async (importOriginal) => ({ ...(await importOriginal<object>()), useNavigate: () => mocks.navigate }));

const renderSettings = () =>
  render(
    <MemoryRouter>
      <Settings />
    </MemoryRouter>
  );

describe("settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAdmin = false;
    mocks.unread = 0;
    mocks.instance = null;
    mocks.user = { id: "u1", name: "Ada", username: "ada", displayName: null, email: "ada@example.com", image: null, units: "original", theme: "system", locale: null };
    mocks.updatePreferences.mockResolvedValue({});
  });

  it("shows only the visitor card without an account", () => {
    mocks.user = null;
    renderSettings();
    expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Security" })).toBeNull();
  });

  it("shows the account, the inline preferences and the data and log out rows", () => {
    renderSettings();
    expect(screen.getByRole("link", { name: /Ada/ }).getAttribute("href")).toBe("/settings/profile");
    expect(screen.getByRole("link", { name: /Ada/ }).textContent).toContain("@ada");
    for (const name of ["Profile", "Household", "Security", "Export & delete", "Log out"]) {
      expect(screen.getByRole("option", { name })).toBeTruthy();
    }
    expect(screen.getByRole("button", { name: /Language/ })).toBeTruthy();
    expect(screen.getByLabelText("Theme")).toBeTruthy();
    expect(screen.getByLabelText("Units")).toBeTruthy();
  });

  it("leads to the household, the notifications, the email settings and the connections", () => {
    renderSettings();
    expect(screen.getByRole("link", { name: "Notifications" }).getAttribute("href")).toBe("/notifications");
    for (const [name, path] of [
      ["Household", "/settings/household"],
      ["Email notifications", "/settings/notifications"],
      ["API keys", "/settings/api-keys"],
      ["Webhooks", "/settings/webhooks"],
      ["Connect an AI (MCP)", "/settings/mcp"],
      ["Shared links", "/settings/shared-links"],
    ]) {
      fireEvent.click(screen.getByRole("option", { name }));
      expect(mocks.navigate).toHaveBeenLastCalledWith(path);
    }
  });

  it("greys out the connections the server has turned off, with a hint", () => {
    mocks.instance = testInstance({ apiEnabled: false, webhooksEnabled: true });
    renderSettings();
    for (const name of ["API keys", "Connect an AI (MCP)"]) {
      const row = screen.getByRole("option", { name: new RegExp(name.replace(/[()]/g, "\\$&")) });
      expect(row.getAttribute("aria-disabled")).toBe("true");
      expect(row.textContent).toContain("Turned off on this server");
      fireEvent.click(row);
    }
    expect(screen.getByRole("option", { name: "Webhooks" }).getAttribute("aria-disabled")).toBeNull();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("shows the unread notifications at the top", () => {
    mocks.unread = 3;
    renderSettings();
    const link = screen.getByRole("link", { name: "Notifications, 3 new" });
    expect(link.textContent).toContain("3");
  });

  it("shows the admin panel only to admins", () => {
    renderSettings();
    expect(screen.queryByRole("option", { name: "Admin panel" })).toBeNull();
    mocks.isAdmin = true;
    renderSettings();
    expect(screen.getByRole("option", { name: "Admin panel" })).toBeTruthy();
  });

  it("saves the units with the account", async () => {
    renderSettings();
    fireEvent.click(screen.getByRole("radio", { name: "Metric" }));
    await waitFor(() => expect(mocks.updatePreferences).toHaveBeenCalledWith({ units: "metric" }));
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("saves the theme with the account", async () => {
    renderSettings();
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    await waitFor(() => expect(mocks.updatePreferences).toHaveBeenCalledWith({ theme: "dark" }));
  });

  it("logs out", () => {
    renderSettings();
    fireEvent.click(screen.getByRole("option", { name: "Log out" }));
    expect(mocks.signOut).toHaveBeenCalled();
  });
});
