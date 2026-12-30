import type { PublicInstance } from "@risu/shared/instance";
import type { PublicUser } from "@risu/shared/user";
import { RouterProvider } from "@heroui/react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { i18n } from "@/i18n/i18n";
import { testInstance } from "@/test/instanceFixtures";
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
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

vi.mock("@/contexts/authContext", () => ({
  useAuth: () => ({ user: mocks.user, userLoggedIn: mocks.user !== null, isAdmin: mocks.isAdmin, signOut: mocks.signOut, refresh: mocks.refresh }),
}));
vi.mock("@/hooks/useUnreadNotifications", () => ({ useUnreadNotifications: () => mocks.unread }));
vi.mock("@/api/me", () => ({ updatePreferences: mocks.updatePreferences }));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("react-router", async (importOriginal) => ({ ...(await importOriginal<object>()), useNavigate: () => mocks.navigate }));

const renderSettings = () =>
  render(
    <MemoryRouter>
      <RouterProvider navigate={mocks.navigate}>
        <Settings />
      </RouterProvider>
    </MemoryRouter>
  );

describe("settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAdmin = false;
    mocks.unread = 0;
    mocks.instance = null;
    mocks.user = { id: "u1", name: "Ada", username: "ada", displayName: null, email: "ada@example.com", image: null, units: "original", theme: "system", showNutrition: true, locale: null };
    mocks.updatePreferences.mockResolvedValue({});
  });

  it("shows only the visitor card without an account", () => {
    mocks.user = null;
    renderSettings();
    expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Account" })).toBeNull();
  });

  it("ends with the app footer showing the version", () => {
    mocks.instance = testInstance({ version: "1.4.0" });
    renderSettings();
    const footer = screen.getByTestId("page-footer");
    expect(within(footer).getByText("Risu")).toBeTruthy();
    expect(within(footer).getByText("1.4.0")).toBeTruthy();
  });

  it("shows the whole profile card as the way to the profile, and the value rows of the app", () => {
    renderSettings();
    const profile = screen.getByRole("link", { name: /Ada/ });
    expect(profile.getAttribute("href")).toBe("/settings/profile");
    expect(profile.textContent).toContain("@ada");
    expect(screen.queryByRole("option", { name: "Profile" })).toBeNull();
    expect(screen.getByRole("option", { name: /^Language/ }).textContent).toContain("English");
    expect(screen.getByRole("option", { name: /^Theme/ }).textContent).toContain("System");
    expect(screen.getByRole("option", { name: /^Units/ }).textContent).toContain("As written");
  });

  it("leads to every page of the settings", () => {
    renderSettings();
    for (const [name, path] of [
      ["Notifications", "/notifications"],
      ["Household", "/settings/household"],
      ["Account & security", "/settings/account"],
      ["Nutrition", "/settings/nutrition"],
      ["Export & import", "/settings/data"],
      ["Shared links", "/settings/shared-links"],
      ["Cooking history", "/settings/cooking-history"],
      ["Connect an AI", "/settings/mcp"],
      ["API keys", "/settings/api-keys"],
      ["Webhooks", "/settings/webhooks"],
    ]) {
      const row = screen.getByRole("option", { name });
      // A link, so it shows its address and opens in a new tab like one
      expect(row.getAttribute("href")).toBe(path);
      fireEvent.click(row);
      expect(mocks.navigate.mock.lastCall?.[0]).toBe(path);
    }
    expect(screen.queryByRole("option", { name: "Notification settings" })).toBeNull();
  });

  it("shows the unread notifications at the top", () => {
    mocks.unread = 3;
    renderSettings();
    const row = screen.getByRole("option", { name: "Notifications, 3 new" });
    expect(row.textContent).toContain("3");
  });

  it("groups the settings as Account, App and Data & connections, with what is looked at and admin at the top and log out last", () => {
    mocks.isAdmin = true;
    renderSettings();
    const labels = Array.from(document.querySelectorAll(".section-label")).map((node) => node.textContent);
    expect(labels).toEqual(["Account", "App", "Data & connections"]);
    const rows = (name: string) => within(screen.getByRole("listbox", { name })).getAllByRole("option").map((row) => row.getAttribute("data-key"));
    expect(rows("Account")).toEqual(["household", "account", "diet", "nutrition"]);
    expect(rows("App")).toEqual(["language", "theme", "units"]);
    expect(rows("Data & connections")).toEqual(["data", "shared-links", "mcp", "api-keys", "webhooks"]);
    expect(rows("Log out")).toEqual(["log-out"]);
    expect(rows("Notifications, Cooking history, Admin")).toEqual(["notifications", "cooking-history", "admin"]);
  });

  it("greys out what the server has turned off, with a hint", () => {
    mocks.instance = testInstance({ apiEnabled: false, webhooksEnabled: true });
    renderSettings();
    for (const name of ["API keys", "Connect an AI"]) {
      const row = screen.getByRole("option", { name: new RegExp(name) });
      expect(row.getAttribute("aria-disabled")).toBe("true");
      expect(row.textContent).toContain("Turned off on this server");
      fireEvent.click(row);
    }
    expect(screen.getByRole("option", { name: "Webhooks" }).getAttribute("aria-disabled")).toBeNull();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("shows the admin panel only to admins", () => {
    renderSettings();
    expect(screen.queryByRole("option", { name: "Admin" })).toBeNull();
    mocks.isAdmin = true;
    renderSettings();
    expect(screen.getByRole("option", { name: "Admin" })).toBeTruthy();
  });

  it("chooses the units in a small sheet and saves them with the account", async () => {
    renderSettings();
    fireEvent.click(screen.getByRole("option", { name: /^Units/ }));
    const sheet = await screen.findByRole("listbox", { name: "Units" });
    fireEvent.click(await within(sheet).findByRole("option", { name: "Metric" }));
    await waitFor(() => expect(mocks.updatePreferences).toHaveBeenCalledWith({ units: "metric" }));
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("chooses the theme in a small sheet and saves it with the account", async () => {
    renderSettings();
    fireEvent.click(screen.getByRole("option", { name: /^Theme/ }));
    const sheet = await screen.findByRole("listbox", { name: "Theme" });
    fireEvent.click(await within(sheet).findByRole("option", { name: "Dark" }));
    await waitFor(() => expect(mocks.updatePreferences).toHaveBeenCalledWith({ theme: "dark" }));
  });

  it("chooses the language in a small sheet and saves it with the account", async () => {
    renderSettings();
    fireEvent.click(screen.getByRole("option", { name: /^Language/ }));
    const sheet = await screen.findByRole("listbox", { name: "Language" });
    fireEvent.click(await within(sheet).findByRole("option", { name: "Deutsch" }));
    await waitFor(() => expect(mocks.updatePreferences).toHaveBeenCalledWith({ locale: "de" }));
    await i18n.changeLanguage("en");
    localStorage.clear();
  });

  it("saves the language only once it has loaded, so a refusal is told in it", async () => {
    let loaded = () => {};
    const change = vi.spyOn(i18n, "changeLanguage").mockReturnValue(new Promise<never>((resolve) => {
      loaded = resolve as () => void;
    }));
    renderSettings();
    fireEvent.click(screen.getByRole("option", { name: /^Language/ }));
    const sheet = await screen.findByRole("listbox", { name: "Language" });
    fireEvent.click(await within(sheet).findByRole("option", { name: "Deutsch" }));
    expect(change).toHaveBeenCalledWith("de");
    expect(mocks.updatePreferences).not.toHaveBeenCalled();
    loaded();
    await waitFor(() => expect(mocks.updatePreferences).toHaveBeenCalledWith({ locale: "de" }));
    change.mockRestore();
    localStorage.clear();
  });

  it("logs out", () => {
    renderSettings();
    fireEvent.click(screen.getByRole("option", { name: "Log out" }));
    expect(mocks.signOut).toHaveBeenCalled();
  });

  it("shows the log out row as busy while the session ends, and takes no second tap", async () => {
    let finish = () => {};
    mocks.signOut.mockReturnValue(new Promise<void>((resolve) => {
      finish = resolve;
    }));
    renderSettings();
    const row = screen.getByRole("option", { name: "Log out" });
    fireEvent.click(row);
    await waitFor(() => expect(row.getAttribute("aria-disabled")).toBe("true"));
    expect(within(row).getByLabelText("Loading")).toBeTruthy();
    fireEvent.click(row);
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
    finish();
    await waitFor(() => expect(row.getAttribute("aria-disabled")).toBeNull());
  });

  it("says that logging out failed when the server cannot be reached, and lets the person try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.signOut.mockRejectedValue(new TypeError("Failed to fetch"));
    renderSettings();
    const row = screen.getByRole("option", { name: "Log out" });
    fireEvent.click(row);
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Could not log out. Check your connection and try again."));
    await waitFor(() => expect(row.getAttribute("aria-disabled")).toBeNull());
    fireEvent.click(row);
    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledTimes(2));
  });

  it("shows the server's own reason when logging out was refused", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.signOut.mockRejectedValue(new ApiRequestError(429, undefined, "Slow down"));
    renderSettings();
    fireEvent.click(screen.getByRole("option", { name: "Log out" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Too many attempts. Try again later."));
  });
});
