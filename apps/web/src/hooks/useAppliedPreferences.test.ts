import type { PublicUser } from "@risu/shared/user";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n, LANGUAGE_STORAGE_KEY } from "../i18n/i18n";
import { useAppliedPreferences } from "./useAppliedPreferences";

const mocks = vi.hoisted(() => ({ user: null as Partial<PublicUser> | null, isLoading: false, setTheme: vi.fn(), defaultLanguage: "en" }));

vi.mock("../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, isLoading: mocks.isLoading }) }));
vi.mock("./useInstance", () => ({ useInstance: () => ({ instance: { defaultLanguage: mocks.defaultLanguage } }) }));
vi.mock("@heroui/react", () => ({ useTheme: () => ({ setTheme: mocks.setTheme }) }));

describe("useAppliedPreferences", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.isLoading = false;
    mocks.defaultLanguage = "en";
    await i18n.changeLanguage("en");
  });

  it("leaves a visitor's device settings alone", () => {
    mocks.user = null;
    renderHook(() => useAppliedPreferences());
    expect(mocks.setTheme).not.toHaveBeenCalled();
    expect(i18n.language).toBe("en");
  });

  it("applies the theme and language saved with the account", async () => {
    mocks.user = { theme: "dark", locale: "de" };
    renderHook(() => useAppliedPreferences());
    expect(mocks.setTheme).toHaveBeenCalledWith("dark");
    await vi.waitFor(() => expect(i18n.resolvedLanguage).toBe("de"));
  });

  it("keeps the device's language when the account has none", () => {
    mocks.user = { theme: "light", locale: null };
    renderHook(() => useAppliedPreferences());
    expect(i18n.resolvedLanguage).toBe("en");
  });

  it("uses the admin's default language for a visitor who chose none on this device", async () => {
    mocks.defaultLanguage = "de";
    renderHook(() => useAppliedPreferences());
    await vi.waitFor(() => expect(i18n.resolvedLanguage).toBe("de"));
  });

  it("uses it for an account without a language of its own too", async () => {
    mocks.defaultLanguage = "de";
    mocks.user = { theme: "light", locale: null };
    renderHook(() => useAppliedPreferences());
    await vi.waitFor(() => expect(i18n.resolvedLanguage).toBe("de"));
  });

  it("keeps a language chosen on this device over the default", async () => {
    mocks.defaultLanguage = "de";
    localStorage.setItem(LANGUAGE_STORAGE_KEY, "en");
    renderHook(() => useAppliedPreferences());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(i18n.resolvedLanguage).toBe("en");
  });

  it("waits for the session before it applies the default, and ignores a language the app does not have", async () => {
    mocks.defaultLanguage = "de";
    mocks.isLoading = true;
    const { rerender } = renderHook(() => useAppliedPreferences());
    expect(i18n.resolvedLanguage).toBe("en");
    mocks.isLoading = false;
    mocks.defaultLanguage = "fr";
    rerender();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(i18n.resolvedLanguage).toBe("en");
  });
});
