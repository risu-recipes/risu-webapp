import type { AdminSettings as AdminSettingsData } from "@risu/shared/instance";
import { maxInstanceNameLength } from "@risu/shared/instance";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/renderWithProviders";
import { AdminSettings } from "./adminSettings";

const mocks = vi.hoisted(() => ({
  getAdminSettings: vi.fn(),
  saveAdminSettings: vi.fn(),
  sendTestEmail: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/api/admin", () => ({
  getAdminSettings: mocks.getAdminSettings,
  saveAdminSettings: mocks.saveAdminSettings,
  sendTestEmail: mocks.sendTestEmail,
}));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const settings = (overrides: Partial<AdminSettingsData> = {}): AdminSettingsData => ({
  instanceName: "Risu",
  defaultLanguage: "en",
  registration: "invite",
  publicContent: false,
  smtp: { enabled: false, host: "", from: "" },
  ...overrides,
});

const renderSettings = () => renderWithProviders(<AdminSettings />, { otherRoutes: { "/admin": "Admin area" } });

describe("adminSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getAdminSettings.mockResolvedValue(settings());
  });

  it("shows grey fields while the settings load", () => {
    mocks.getAdminSettings.mockReturnValue(new Promise(() => {}));
    renderSettings();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    expect(screen.queryByLabelText("Instance name")).toBeNull();
  });

  it("shows the saved settings and keeps save disabled until something changes", async () => {
    renderSettings();
    expect(await screen.findByLabelText("Instance name")).toHaveProperty("value", "Risu");
    expect(screen.getByRole("radio", { name: "Invite only" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("button", { name: "Save changes" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Discard" }).hasAttribute("disabled")).toBe(true);
  });

  it("stops the instance name at the length the server takes", async () => {
    renderSettings();
    expect((await screen.findByLabelText("Instance name")).getAttribute("maxlength")).toBe(String(maxInstanceNameLength));
  });

  it("saves only what changed", async () => {
    mocks.saveAdminSettings.mockResolvedValue(settings({ registration: "closed" }));
    renderSettings();
    fireEvent.click(await screen.findByRole("radio", { name: "Closed" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.saveAdminSettings).toHaveBeenCalledWith({ registration: "closed" }));
    expect((await screen.findByRole("button", { name: "Save changes" })).hasAttribute("disabled")).toBe(true);
  });

  it("toggles the visibility for visitors", async () => {
    mocks.saveAdminSettings.mockResolvedValue(settings({ publicContent: true }));
    renderSettings();
    fireEvent.click(await screen.findByRole("switch", { name: "Visible without an account" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.saveAdminSettings).toHaveBeenCalledWith({ publicContent: true }));
  });

  it("refuses an empty name", async () => {
    renderSettings();
    fireEvent.change(await screen.findByLabelText("Instance name"), { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("The name is required")).toBeTruthy();
    expect(mocks.saveAdminSettings).not.toHaveBeenCalled();
  });

  it("discards the changes", async () => {
    renderSettings();
    fireEvent.change(await screen.findByLabelText("Instance name"), { target: { value: "Home" } });
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByLabelText("Instance name")).toHaveProperty("value", "Risu");
  });

  it("says email is not configured and disables the test mail", async () => {
    renderSettings();
    expect(await screen.findByText("Not configured")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send test email" }).hasAttribute("disabled")).toBe(true);
  });

  it("sends a test email when email is configured", async () => {
    mocks.getAdminSettings.mockResolvedValue(settings({ smtp: { enabled: true, host: "smtp.example.org:587", from: "kitchen@example.org" } }));
    mocks.sendTestEmail.mockResolvedValue("ada@example.com");
    renderSettings();
    expect(await screen.findByText("Configured")).toBeTruthy();
    expect(screen.getByText("smtp.example.org:587")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send test email" }));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Test email sent to ada@example.com"));
  });

  it("offers to try again when loading failed", async () => {
    mocks.getAdminSettings.mockRejectedValueOnce(new Error("offline"));
    renderSettings();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Instance name")).toBeTruthy();
  });

  it("asks before it is left with changes, and no more once they are saved", async () => {
    mocks.saveAdminSettings.mockResolvedValue(settings({ registration: "closed" }));
    const { router } = renderSettings();
    fireEvent.click(await screen.findByRole("radio", { name: "Closed" }));
    await act(() => router.navigate("/admin"));
    const question = await screen.findByRole("alertdialog", { name: "Discard your changes?" });
    fireEvent.click(within(question).getByRole("button", { name: "Keep editing" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled());
    await act(() => router.navigate("/admin"));
    expect(await screen.findByText("Admin area")).toBeTruthy();
  });
});
