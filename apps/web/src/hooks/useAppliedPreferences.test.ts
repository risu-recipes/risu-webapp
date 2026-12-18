import type { PublicUser } from "@risu/shared/user";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../i18n/i18n";
import { useAppliedPreferences } from "./useAppliedPreferences";

const mocks = vi.hoisted(() => ({ user: null as Partial<PublicUser> | null, setTheme: vi.fn() }));

vi.mock("../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@heroui/react", () => ({ useTheme: () => ({ setTheme: mocks.setTheme }) }));

describe("useAppliedPreferences", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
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
});
