import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationSettings } from "./notificationSettings";

const mocks = vi.hoisted(() => ({
  getNotificationPreferences: vi.fn(),
  patchNotificationPreferences: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
  user: { emailVerified: true },
}));

vi.mock("@/api/notifications", () => ({
  getNotificationPreferences: mocks.getNotificationPreferences,
  patchNotificationPreferences: mocks.patchNotificationPreferences,
}));
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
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

const isOn = (name: string) => (screen.getByRole("switch", { name }) as HTMLInputElement).checked;

describe("notification settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getNotificationPreferences.mockResolvedValue(preferences(true));
    mocks.user = { emailVerified: true };
  });

  it("says that emails need a confirmed address, with the way there, and turns the email switches off until then", async () => {
    mocks.user = { emailVerified: false };
    renderPage();
    expect(await screen.findByText("Confirm your email address first")).toBeTruthy();
    expect(screen.getByRole("link", { name: "account settings" }).getAttribute("href")).toBe("/settings/account");
    expect((screen.getByRole("switch", { name: "Emails" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("switch", { name: "Household invites by email" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("switch", { name: "Household invites in the app" }) as HTMLInputElement).disabled).toBe(false);
    expect(screen.queryByText("Email is not set up on this server")).toBeNull();
  });

  it("lists each event that applies with a switch for the app and one for email", async () => {
    renderPage();
    const events = await screen.findByRole("list", { name: "Events" });
    expect(within(events).getAllByRole("listitem")).toHaveLength(4);
    expect(isOn("Requests to go public in the app")).toBe(true);
    expect(isOn("Requests to go public by email")).toBe(true);
    expect(isOn("Household invites by email")).toBe(false);
    expect(screen.queryByRole("switch", { name: "New reports in the app" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "Paused webhooks in the app" })).toBeNull();
    expect(screen.queryByText("Email is not set up on this server")).toBeNull();
  });

  it("shows a subtitle only where the title is unclear", async () => {
    renderPage();
    expect(await screen.findByText("For recipes others saved")).toBeTruthy();
    const invites = screen.getByRole("switch", { name: "Household invites in the app" }).closest("li")!;
    expect(invites.querySelector(".hint")).toBeNull();
  });

  it("shows the reports to admins and paused webhooks to someone with a webhook", async () => {
    mocks.getNotificationPreferences.mockResolvedValue({ emailAvailable: true, kinds: { ...preferences(true).kinds, report_new: channels(true, false), webhook_paused: channels(true, true) } });
    renderPage();
    expect(await screen.findByRole("switch", { name: "New reports in the app" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Paused webhooks by email" })).toBeTruthy();
  });

  it("saves a switch and shows what the server answers", async () => {
    mocks.patchNotificationPreferences.mockResolvedValue({ ...preferences(true), kinds: { ...preferences(true).kinds, household_invite: channels(true, true) } });
    renderPage();
    fireEvent.click(await screen.findByRole("switch", { name: "Household invites by email" }));
    await waitFor(() => expect(mocks.patchNotificationPreferences).toHaveBeenCalledWith({ household_invite: { email: true } }));
    await waitFor(() => expect(isOn("Household invites by email")).toBe(true));
  });

  it("can turn off the in-app notifications of an event", async () => {
    mocks.patchNotificationPreferences.mockResolvedValue(preferences(true));
    renderPage();
    fireEvent.click(await screen.findByRole("switch", { name: "Invite accepted in the app" }));
    await waitFor(() => expect(mocks.patchNotificationPreferences).toHaveBeenCalledWith({ invite_accepted: { inApp: false } }));
  });

  it("turns off the email of every event with the one Emails switch", async () => {
    const off = { ...preferences(true), kinds: Object.fromEntries(Object.keys(preferences(true).kinds).map((kind) => [kind, channels(true, false)])) };
    mocks.patchNotificationPreferences.mockResolvedValue(off);
    renderPage();
    const emails = await screen.findByRole("switch", { name: "Emails" });
    expect((emails as HTMLInputElement).checked).toBe(true);
    fireEvent.click(emails);
    await waitFor(() =>
      expect(mocks.patchNotificationPreferences).toHaveBeenCalledWith({
        public_request: { email: false },
        household_invite: { email: false },
        invite_accepted: { email: false },
        report_resolved: { email: false },
      })
    );
    expect(mocks.patchNotificationPreferences).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(isOn("Emails")).toBe(false));
    expect(isOn("Requests to go public by email")).toBe(false);
  });

  it("turns the email of every event on again with the Emails switch", async () => {
    const off = { ...preferences(true), kinds: Object.fromEntries(Object.keys(preferences(true).kinds).map((kind) => [kind, channels(true, false)])) };
    mocks.getNotificationPreferences.mockResolvedValue(off);
    mocks.patchNotificationPreferences.mockResolvedValue(preferences(true));
    renderPage();
    const emails = await screen.findByRole("switch", { name: "Emails" });
    expect((emails as HTMLInputElement).checked).toBe(false);
    fireEvent.click(emails);
    await waitFor(() => expect(mocks.patchNotificationPreferences).toHaveBeenCalledWith(expect.objectContaining({ public_request: { email: true }, household_invite: { email: true } })));
  });

  it("explains that email is off and disables every email switch", async () => {
    mocks.getNotificationPreferences.mockResolvedValue(preferences(false));
    renderPage();
    expect(await screen.findByText("Email is not set up on this server")).toBeTruthy();
    expect((screen.getByRole("switch", { name: "Emails" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("switch", { name: "Household invites by email" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("switch", { name: "Household invites in the app" }) as HTMLInputElement).disabled).toBe(false);
  });
});
