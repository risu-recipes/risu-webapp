import type { AdminSettings } from "@risu/shared/instance";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAdminSettings } from "./useAdminSettings";

const mocks = vi.hoisted(() => ({
  saveAdminSettings: vi.fn(),
  sendTestEmail: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../api/admin", () => ({ saveAdminSettings: mocks.saveAdminSettings, sendTestEmail: mocks.sendTestEmail }));
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const saved: AdminSettings = {
  instanceName: "Kitchen",
  defaultLanguage: "en",
  registration: "invite",
  publicContent: false,
  smtp: { enabled: false, host: "", from: "" },
};

describe("useAdminSettings", () => {
  const onSaved = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("starts clean and becomes dirty with a change", () => {
    const { result } = renderHook(() => useAdminSettings(saved, onSaved));
    expect(result.current.isDirty).toBe(false);
    act(() => result.current.update({ registration: "closed" }));
    expect(result.current.isDirty).toBe(true);
  });

  it("saves only what changed", async () => {
    mocks.saveAdminSettings.mockResolvedValue({ ...saved, registration: "closed" });
    const { result } = renderHook(() => useAdminSettings(saved, onSaved));
    act(() => result.current.update({ registration: "closed" }));
    await act(() => result.current.save());
    expect(mocks.saveAdminSettings).toHaveBeenCalledWith({ registration: "closed" });
    expect(onSaved).toHaveBeenCalledWith({ ...saved, registration: "closed" });
    expect(mocks.toast.success).toHaveBeenCalledWith("Settings saved");
  });

  it("does not save without a name", async () => {
    const { result } = renderHook(() => useAdminSettings(saved, onSaved));
    act(() => result.current.update({ instanceName: "  " }));
    await act(() => result.current.save());
    expect(mocks.saveAdminSettings).not.toHaveBeenCalled();
    expect(result.current.nameError).toBe("The name is required");
  });

  it("discards the changes", () => {
    const { result } = renderHook(() => useAdminSettings(saved, onSaved));
    act(() => result.current.update({ publicContent: true }));
    act(() => result.current.discard());
    expect(result.current.draft.publicContent).toBe(false);
    expect(result.current.isDirty).toBe(false);
  });

  it("returns the address the test email went to", async () => {
    mocks.sendTestEmail.mockResolvedValue("ada@example.com");
    const { result } = renderHook(() => useAdminSettings(saved, onSaved));
    let sentTo = "";
    await act(async () => {
      sentTo = await result.current.sendTest();
    });
    expect(sentTo).toBe("ada@example.com");
  });

  it("explains a test email that could not be sent", async () => {
    const { ApiRequestError } = await import("../../../api/client");
    mocks.sendTestEmail.mockRejectedValue(new ApiRequestError(502, "email_failed", "No"));
    const { result } = renderHook(() => useAdminSettings(saved, onSaved));
    await act(() => result.current.sendTest());
    expect(mocks.toast.danger).toHaveBeenCalledWith("The email could not be sent. Check the SMTP settings.");
  });
});
