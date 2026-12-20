import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationSettings } from "./notificationSettings";

const mocks = vi.hoisted(() => ({
  getNotificationPreferences: vi.fn(),
  patchNotificationPreferences: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../api/notifications", () => ({
  getNotificationPreferences: mocks.getNotificationPreferences,
  patchNotificationPreferences: mocks.patchNotificationPreferences,
}));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const channels = (inApp: boolean, email: boolean) => ({ inApp, email });
const preferences = (emailAvailable: boolean) => ({
  emailAvailable,
  kinds: {
    public_request: channels(true, true),
    household_invite: channels(true, false),
    invite_accepted: channels(true, false),
    report_resolved: channels(true, false),
  },
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <NotificationSettings />
    </MemoryRouter>
  );

describe("notification settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getNotificationPreferences.mockResolvedValue(preferences(true));
  });

  it("lists the kinds that apply with their channels", async () => {
    renderPage();
    const email = await screen.findByRole("region", { name: "By email" });
    expect((within(email).getByRole("switch", { name: "Requests to make a recipe public" }) as HTMLInputElement).checked).toBe(true);
    expect((within(email).getByRole("switch", { name: "Household invites" }) as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByRole("switch", { name: "New reports" })).toBeNull();
    expect(screen.queryByText("Email is not set up on this server")).toBeNull();
  });

  it("shows the reports to admins", async () => {
    mocks.getNotificationPreferences.mockResolvedValue({ emailAvailable: true, kinds: { ...preferences(true).kinds, report_new: channels(true, false) } });
    renderPage();
    expect(await screen.findAllByRole("switch", { name: "New reports" })).toHaveLength(2);
  });

  it("saves a switch and shows what the server answers", async () => {
    mocks.patchNotificationPreferences.mockResolvedValue({ ...preferences(true), kinds: { ...preferences(true).kinds, household_invite: channels(true, true) } });
    renderPage();
    const email = await screen.findByRole("region", { name: "By email" });
    fireEvent.click(within(email).getByRole("switch", { name: "Household invites" }));
    await waitFor(() => expect(mocks.patchNotificationPreferences).toHaveBeenCalledWith({ household_invite: { email: true } }));
    await waitFor(() => expect((within(email).getByRole("switch", { name: "Household invites" }) as HTMLInputElement).checked).toBe(true));
  });

  it("turns off the email of every kind with one request, and then has nothing left to turn off", async () => {
    const off = { ...preferences(true), kinds: Object.fromEntries(Object.keys(preferences(true).kinds).map((kind) => [kind, channels(true, false)])) };
    mocks.patchNotificationPreferences.mockResolvedValue(off);
    renderPage();
    const email = await screen.findByRole("region", { name: "By email" });
    fireEvent.click(within(email).getByRole("button", { name: "Turn off all emails" }));
    await waitFor(() =>
      expect(mocks.patchNotificationPreferences).toHaveBeenCalledWith({
        public_request: { email: false },
        household_invite: { email: false },
        invite_accepted: { email: false },
        report_resolved: { email: false },
      })
    );
    expect(mocks.patchNotificationPreferences).toHaveBeenCalledTimes(1);
    await waitFor(() => expect((within(email).getByRole("switch", { name: "Requests to make a recipe public" }) as HTMLInputElement).checked).toBe(false));
    expect(within(email).getByRole("button", { name: "Turn off all emails" }).hasAttribute("disabled")).toBe(true);
  });

  it("disables turning off all emails while email is unavailable", async () => {
    mocks.getNotificationPreferences.mockResolvedValue(preferences(false));
    renderPage();
    const email = await screen.findByRole("region", { name: "By email" });
    expect(within(email).getByRole("button", { name: "Turn off all emails" }).hasAttribute("disabled")).toBe(true);
  });

  it("can turn off the in-app notifications of a kind", async () => {
    mocks.patchNotificationPreferences.mockResolvedValue(preferences(true));
    renderPage();
    const inApp = await screen.findByRole("region", { name: "In the app" });
    fireEvent.click(within(inApp).getByRole("switch", { name: "Invite accepted" }));
    await waitFor(() => expect(mocks.patchNotificationPreferences).toHaveBeenCalledWith({ invite_accepted: { inApp: false } }));
  });

  it("explains that email is off and disables its switches", async () => {
    mocks.getNotificationPreferences.mockResolvedValue(preferences(false));
    renderPage();
    expect(await screen.findByText("Email is not set up on this server")).toBeTruthy();
    const email = screen.getByRole("region", { name: "By email" });
    for (const input of within(email).getAllByRole("switch")) {
      expect((input as HTMLInputElement).disabled).toBe(true);
    }
    const inApp = screen.getByRole("region", { name: "In the app" });
    expect((within(inApp).getAllByRole("switch")[0] as HTMLInputElement).disabled).toBe(false);
  });
});
