import type { Notification } from "@risu/shared/notification";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Notifications } from "./notifications";

const mocks = vi.hoisted(() => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  deleteNotification: vi.fn(),
  acceptInvite: vi.fn(),
  declineInvite: vi.fn(),
  getRecipe: vi.fn(),
  updateRecipe: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../api/notifications", () => ({
  listNotifications: mocks.listNotifications,
  markNotificationRead: mocks.markNotificationRead,
  markAllNotificationsRead: mocks.markAllNotificationsRead,
  deleteNotification: mocks.deleteNotification,
}));
vi.mock("../../api/household", () => ({ acceptInvite: mocks.acceptInvite, declineInvite: mocks.declineInvite }));
vi.mock("../../api/recipes", () => ({ getRecipe: mocks.getRecipe, updateRecipe: mocks.updateRecipe }));
vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ refresh: vi.fn() }) }));
vi.mock("../../contexts/liveContext", () => ({ useLive: () => ({ notifications: 0 }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const now = new Date().toISOString();
const items: Notification[] = [
  { id: "n1", kind: "public_request", data: { recipeId: "r1", title: "Plum cake", requesterName: "Mia" }, createdAt: now, readAt: null },
  { id: "n2", kind: "household_invite", data: { inviteId: "i1", householdName: "Home", inviterName: "Leo" }, createdAt: now, readAt: null },
  { id: "n3", kind: "invite_accepted", data: { via: "instance", userName: "Anna" }, createdAt: now, readAt: now },
];

const renderPage = () =>
  render(
    <MemoryRouter>
      <Notifications />
    </MemoryRouter>
  );

describe("notifications page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listNotifications.mockResolvedValue({ items, total: 3, page: 1, pageSize: 25, unread: 2 });
    mocks.markNotificationRead.mockResolvedValue(1);
    mocks.markAllNotificationsRead.mockResolvedValue(0);
    mocks.deleteNotification.mockResolvedValue(0);
  });

  it("shows each kind with its sentence, the unread count and the link to the recipe", async () => {
    renderPage();
    const list = await screen.findByRole("list", { name: "Notifications" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("2 unread")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Plum cake" }).getAttribute("href")).toBe("/recipe/r1");
    expect(list.textContent).toContain("Mia");
    expect(list.textContent).toContain("invited you to the household");
    expect(list.textContent).toContain("Anna signed up with your invite");
  });

  it("marks one notification read from the dot on its avatar", async () => {
    renderPage();
    await screen.findByRole("list", { name: "Notifications" });
    fireEvent.click(screen.getAllByRole("button", { name: "Unread. Mark as read" })[0]);
    await waitFor(() => expect(mocks.markNotificationRead).toHaveBeenCalledWith("n1"));
  });

  it("marks only unread ones with a dot on the avatar and gives read rows no spacer", async () => {
    renderPage();
    const list = await screen.findByRole("list", { name: "Notifications" });
    expect(within(list).getAllByRole("button", { name: "Unread. Mark as read" })).toHaveLength(2);
    const read = within(list).getAllByRole("listitem").filter((row) => !within(row).queryByRole("button", { name: "Unread. Mark as read" }));
    expect(read).toHaveLength(1);
    expect(read[0].querySelector("[aria-hidden].w-8")).toBeNull();
  });

  it("marks everything read", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Mark all read" }));
    await waitFor(() => expect(mocks.markAllNotificationsRead).toHaveBeenCalled());
  });

  it("makes the recipe public from the request", async () => {
    mocks.getRecipe.mockResolvedValue({ id: "r1", title: "Plum cake", language: "en", visibility: "private" });
    mocks.updateRecipe.mockResolvedValue({});
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Make public" }));
    await waitFor(() => expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", expect.objectContaining({ visibility: "public" }), undefined));
    expect(mocks.deleteNotification).toHaveBeenCalledWith("n1");
  });

  it("dismisses a request", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(mocks.deleteNotification).toHaveBeenCalledWith("n1"));
  });

  it("asks before joining a household, naming what is shared", async () => {
    mocks.acceptInvite.mockResolvedValue({});
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
    expect(await screen.findByText("Join Leo's household \"Home\"?")).toBeTruthy();
    expect(screen.getByText(/Your own plan and list are hidden and come back when you leave/)).toBeTruthy();
    expect(mocks.acceptInvite).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Join household" }));
    await waitFor(() => expect(mocks.acceptInvite).toHaveBeenCalledWith("i1"));
  });

  it("declines a household invite", async () => {
    mocks.declineInvite.mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
    await waitFor(() => expect(mocks.declineInvite).toHaveBeenCalledWith("i1"));
  });

  it("removes a notification that has no actions of its own", async () => {
    renderPage();
    await screen.findByText("Plum cake");
    const [, accepted] = screen.getAllByRole("button", { name: "Delete notification" });
    fireEvent.click(accepted);
    await waitFor(() => expect(mocks.deleteNotification).toHaveBeenCalledWith("n3"));
  });

  it("removes a household invite notification without answering the invite", async () => {
    renderPage();
    await screen.findByText("Plum cake");
    const [invite] = screen.getAllByRole("button", { name: "Delete notification" });
    fireEvent.click(invite);
    await waitFor(() => expect(mocks.deleteNotification).toHaveBeenCalledWith("n2"));
    expect(mocks.declineInvite).not.toHaveBeenCalled();
  });

  it("links admins to the reports for a new report", async () => {
    mocks.listNotifications.mockResolvedValue({
      items: [{ id: "n9", kind: "report_new", data: { reportId: "p1", targetType: "recipe", targetId: "r2", title: "Spam pie", reason: "spam" }, createdAt: now, readAt: null }],
      total: 1,
      page: 1,
      pageSize: 25,
      unread: 1,
    });
    renderPage();
    expect((await screen.findByRole("link", { name: "Open reports" })).getAttribute("href")).toBe("/admin/reports");
    expect(screen.getByText(/Spam pie/).textContent).toContain("Spam");
  });

  it("links to the webhooks when one was paused", async () => {
    mocks.listNotifications.mockResolvedValue({
      items: [{ id: "n10", kind: "webhook_paused", data: { webhookId: "w1", host: "hooks.example.com" }, createdAt: now, readAt: null }],
      total: 1,
      page: 1,
      pageSize: 25,
      unread: 1,
    });
    renderPage();
    expect((await screen.findByRole("link", { name: "Open webhooks" })).getAttribute("href")).toBe("/settings/webhooks");
    expect(screen.getByText(/hooks\.example\.com/)).toBeTruthy();
  });

  it("opens the notification settings from the gear in the header", async () => {
    renderPage();
    const gear = screen.getByRole("link", { name: "Notification settings" });
    expect(gear.getAttribute("href")).toBe("/settings/notifications");
    expect(gear.closest("header")).toBeTruthy();
  });

  it("shows an empty state without notifications", async () => {
    mocks.listNotifications.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 25, unread: 0 });
    renderPage();
    expect(await screen.findByRole("heading", { name: "No notifications" })).toBeTruthy();
  });

  it("offers to try again when loading fails", async () => {
    mocks.listNotifications.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ items, total: 3, page: 1, pageSize: 25, unread: 2 });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("list", { name: "Notifications" })).toBeTruthy();
  });
});
