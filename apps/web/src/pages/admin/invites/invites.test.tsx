import type { AdminInvite, CreatedInvite } from "@risu/shared/admin";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Invites } from "./invites";

const mocks = vi.hoisted(() => ({
  listInvites: vi.fn(),
  createInvite: vi.fn(),
  revokeInvite: vi.fn(),
  emailEnabled: false,
  registration: "invite" as "open" | "invite" | "closed",
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../api/admin", () => ({ listInvites: mocks.listInvites, createInvite: mocks.createInvite, revokeInvite: mocks.revokeInvite }));
vi.mock("../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: { emailEnabled: mocks.emailEnabled, registration: mocks.registration } }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const invite = (overrides: Partial<AdminInvite> = {}): AdminInvite => ({
  id: "i1",
  email: "mia@example.com",
  status: "open",
  createdAt: "2026-12-01T00:00:00.000Z",
  expiresAt: "2026-12-08T00:00:00.000Z",
  usedAt: null,
  usedBy: null,
  revokedAt: null,
  ...overrides,
});

const created = (overrides: Partial<CreatedInvite> = {}): CreatedInvite => ({
  ...invite({ id: "i2", email: null }),
  link: "http://localhost/register?invite=secret",
  emailStatus: "not_sent",
  ...overrides,
});

const renderInvites = () =>
  render(
    <MemoryRouter>
      <Invites />
    </MemoryRouter>
  );

describe("invites", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.emailEnabled = false;
    mocks.registration = "invite";
    mocks.listInvites.mockResolvedValue([invite()]);
    mocks.createInvite.mockResolvedValue(created());
    mocks.revokeInvite.mockResolvedValue(invite({ status: "revoked" }));
  });

  it("says an invite is not needed while registration is open and does not work while it is closed", async () => {
    mocks.registration = "open";
    const { unmount } = renderInvites();
    expect(await screen.findByText(/Registration is open: anyone can sign up/)).toBeTruthy();
    unmount();
    mocks.registration = "closed";
    renderInvites();
    expect(await screen.findByText(/Registration is closed: nobody new can join, not even with an invite/)).toBeTruthy();
  });

  it("shows no registration note for an invite-only instance", async () => {
    renderInvites();
    await screen.findByText("mia@example.com");
    expect(screen.queryByText(/Registration is/)).toBeNull();
  });

  it("lists the open invites with their address, expiry and a revoke button", async () => {
    renderInvites();
    expect(await screen.findByText("mia@example.com")).toBeTruthy();
    expect(screen.getByText("expires 8 Dec 2026")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Revoke" })).toBeTruthy();
    expect(mocks.listInvites).toHaveBeenCalledWith("open");
  });

  it("creates an invite without an email and shows its link once", async () => {
    renderInvites();
    fireEvent.click(await screen.findByRole("button", { name: "Create invite link" }));
    expect(await screen.findByText("http://localhost/register?invite=secret")).toBeTruthy();
    expect(mocks.createInvite).toHaveBeenCalledWith({ expiresInDays: 7 });
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("http://localhost/register?invite=secret")).toBeNull();
  });

  it("sends the address and says the mail went out", async () => {
    mocks.emailEnabled = true;
    mocks.createInvite.mockResolvedValue(created({ email: "leo@example.com", emailStatus: "sent" }));
    renderInvites();
    fireEvent.change(await screen.findByLabelText("Email (optional)"), { target: { value: "leo@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Create invite link" }));
    expect(await screen.findByText("The invite was also sent to leo@example.com.")).toBeTruthy();
    expect(mocks.createInvite).toHaveBeenCalledWith({ email: "leo@example.com", expiresInDays: 7 });
  });

  it("tells when the mail failed but keeps the link", async () => {
    mocks.createInvite.mockResolvedValue(created({ email: "leo@example.com", emailStatus: "failed" }));
    renderInvites();
    fireEvent.click(await screen.findByRole("button", { name: "Create invite link" }));
    expect(await screen.findByText("The email to leo@example.com could not be sent. Send the link yourself.")).toBeTruthy();
    expect(screen.getByText("http://localhost/register?invite=secret")).toBeTruthy();
  });

  it("does not create an invite for a bad address", async () => {
    renderInvites();
    fireEvent.change(await screen.findByLabelText("Email (optional)"), { target: { value: "nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Create invite link" }));
    expect(await screen.findByText("Please enter a valid email address")).toBeTruthy();
    expect(mocks.createInvite).not.toHaveBeenCalled();
  });

  it("keeps an open invite when the question is cancelled", async () => {
    renderInvites();
    fireEvent.click(await screen.findByRole("button", { name: "Revoke" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Revoke this invite?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.revokeInvite).not.toHaveBeenCalled();
  });

  it("revokes an open invite after asking", async () => {
    renderInvites();
    fireEvent.click(await screen.findByRole("button", { name: "Revoke" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Revoke this invite?" });
    expect(mocks.revokeInvite).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Revoke" }));
    await waitFor(() => expect(mocks.revokeInvite).toHaveBeenCalledWith("i1"));
  });

  it("filters by status", async () => {
    mocks.listInvites.mockImplementation((status?: string) =>
      Promise.resolve(status === "used" ? [invite({ id: "i3", email: "used@example.com", status: "used", usedAt: "2026-12-02T00:00:00.000Z" })] : [invite()])
    );
    renderInvites();
    await screen.findByText("mia@example.com");
    fireEvent.click(screen.getByRole("radio", { name: "Used" }));
    expect(await screen.findByText("used@example.com")).toBeTruthy();
    expect(screen.getByText("used 2 Dec 2026")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Revoke" })).toBeNull();
  });

  it("says when there are none", async () => {
    mocks.listInvites.mockResolvedValue([]);
    renderInvites();
    expect(await screen.findByText("No invites here")).toBeTruthy();
  });
});
