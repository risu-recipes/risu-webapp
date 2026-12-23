import type { PublicInstance } from "@risu/shared/instance";
import type { PublicUser } from "@risu/shared/user";
import { RouterProvider } from "@heroui/react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetNutritionProfileCache } from "../../hooks/useNutritionProfile";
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
  getNutritionProfile: vi.fn(),
}));

vi.mock("../../contexts/authContext", () => ({
  useAuth: () => ({ user: mocks.user, userLoggedIn: mocks.user !== null, isAdmin: mocks.isAdmin, signOut: mocks.signOut, refresh: mocks.refresh }),
}));
vi.mock("../../hooks/useUnreadNotifications", () => ({ useUnreadNotifications: () => mocks.unread }));
vi.mock("../../api/me", () => ({ updatePreferences: mocks.updatePreferences }));
vi.mock("../../api/nutritionProfile", () => ({ getNutritionProfile: mocks.getNutritionProfile }));
vi.mock("../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("react-router", async (importOriginal) => ({ ...(await importOriginal<object>()), useNavigate: () => mocks.navigate }));

// AppShell gives HeroUI's link rows the app's router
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
    mocks.getNutritionProfile.mockResolvedValue(null);
    resetNutritionProfileCache();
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

  it("shows the account, the inline preferences and the data and log out rows", () => {
    renderSettings();
    expect(screen.getByRole("link", { name: /Ada/ }).getAttribute("href")).toBe("/settings/profile");
    expect(screen.getByRole("link", { name: /Ada/ }).textContent).toContain("@ada");
    for (const name of ["Household", "Account", "Export & import", "Log out"]) {
      expect(screen.getByRole("option", { name })).toBeTruthy();
    }
    // The profile card is the way to the profile; no second row for it
    expect(screen.queryByRole("option", { name: "Profile" })).toBeNull();
    expect(screen.getByRole("button", { name: /Language/ })).toBeTruthy();
    expect(screen.getByLabelText("Theme")).toBeTruthy();
    expect(screen.getByLabelText("Units")).toBeTruthy();
  });

  it("leads to the household, the notifications, the email settings and the connections", () => {
    renderSettings();
    for (const [name, path] of [
      ["Notifications", "/notifications"],
      ["Household", "/settings/household"],
      ["Notification settings", "/settings/notifications"],
      ["API keys", "/settings/api-keys"],
      ["Webhooks", "/settings/webhooks"],
      ["Connect an AI", "/settings/mcp"],
      ["Shared links", "/settings/shared-links"],
      ["Export & import", "/settings/data"],
      ["Account", "/settings/account"],
      ["Nutrition", "/settings/nutrition"],
      ["Cooking history", "/settings/cooking-history"],
    ]) {
      const row = screen.getByRole("option", { name });
      // A link, so it shows its address and opens in a new tab like one
      expect(row.getAttribute("href")).toBe(path);
      fireEvent.click(row);
      expect(mocks.navigate.mock.lastCall?.[0]).toBe(path);
    }
  });

  it("greys out the connections the server has turned off, with a hint", () => {
    mocks.instance = testInstance({ apiEnabled: false, webhooksEnabled: true });
    renderSettings();
    for (const name of ["API keys", "Connect an AI"]) {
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
    const row = screen.getByRole("option", { name: "Notifications, 3 new" });
    expect(row.textContent).toContain("3");
  });

  it("groups the settings as Personal, Administration (admins), App and Connections", () => {
    mocks.isAdmin = true;
    renderSettings();
    const labels = Array.from(document.querySelectorAll(".section-label")).map((node) => node.textContent);
    expect(labels).toEqual(["Personal", "Administration", "App", "Connections"]);
    const personal = within(screen.getByRole("listbox", { name: "Personal" })).getAllByRole("option").map((row) => row.textContent);
    expect(personal).toEqual(["Household", "Account", "Nutrition", "Notification settings", "Cooking history", "Export & import"]);
    expect(screen.queryByRole("listbox", { name: "Data" })).toBeNull();
  });

  it("shows the admin panel only to admins", () => {
    renderSettings();
    expect(screen.queryByRole("option", { name: "Admin" })).toBeNull();
    mocks.isAdmin = true;
    renderSettings();
    expect(screen.getByRole("option", { name: "Admin" })).toBeTruthy();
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

  it("has nutrition on its own page, which shows the day once the daily needs are set", async () => {
    mocks.getNutritionProfile.mockResolvedValue({ formula: null, birthYear: null, heightCm: null, weightKg: null, activity: null, goalPercent: null, ownKcal: 2200, updatedAt: "2026-12-22T10:00:00.000Z" });
    renderSettings();
    expect(screen.queryByRole("switch", { name: "Show nutrition" })).toBeNull();
    await waitFor(() => expect(screen.getByRole("option", { name: /Nutrition/ }).textContent).toContain("About 2,200 kcal a day"));
  });

  it("logs out", () => {
    renderSettings();
    fireEvent.click(screen.getByRole("option", { name: "Log out" }));
    expect(mocks.signOut).toHaveBeenCalled();
  });
});
