import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  banUser,
  createInvite,
  createResetLink,
  deleteUser,
  getUser,
  listInvites,
  listUsers,
  logOutUserEverywhere,
  revokeInvite,
  saveAdminSettings,
  sendTestEmail,
  setUserRole,
  unbanUser,
} from "./admin";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("admin api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockResolvedValue({});
  });

  it("lists users with search and paging", async () => {
    await listUsers({ q: "mia", page: 2, pageSize: 25 });
    expect(mocks.request).toHaveBeenCalledWith("/admin/users", { query: { q: "mia", page: 2, pageSize: 25 } });
  });

  it("loads one user by id", async () => {
    await getUser("u/1");
    expect(mocks.request).toHaveBeenCalledWith("/admin/users/u%2F1");
  });

  it("sends user actions to the user's own path", async () => {
    await setUserRole("u/1", "admin");
    expect(mocks.request).toHaveBeenLastCalledWith("/admin/users/u%2F1/role", { method: "PUT", body: { role: "admin" } });
    await banUser("u1", { reason: "spam", expiresAt: "2027-01-01T00:00:00.000Z" });
    expect(mocks.request).toHaveBeenLastCalledWith("/admin/users/u1/ban", { method: "POST", body: { reason: "spam", expiresAt: "2027-01-01T00:00:00.000Z" } });
    await unbanUser("u1");
    expect(mocks.request).toHaveBeenLastCalledWith("/admin/users/u1/unban", { method: "POST" });
    await createResetLink("u1");
    expect(mocks.request).toHaveBeenLastCalledWith("/admin/users/u1/reset-link", { method: "POST" });
    await logOutUserEverywhere("u1");
    expect(mocks.request).toHaveBeenLastCalledWith("/admin/users/u1/revoke-sessions", { method: "POST" });
    await deleteUser("u1");
    expect(mocks.request).toHaveBeenLastCalledWith("/admin/users/u1", { method: "DELETE" });
  });

  it("lists invites by status and unwraps the items", async () => {
    mocks.request.mockResolvedValue({ items: [{ id: "i1" }] });
    expect(await listInvites("open")).toEqual([{ id: "i1" }]);
    expect(mocks.request).toHaveBeenCalledWith("/admin/invites", { query: { status: "open" } });
  });

  it("creates and revokes invites", async () => {
    await createInvite({ email: "a@b.c", expiresInDays: 7 });
    expect(mocks.request).toHaveBeenLastCalledWith("/admin/invites", { method: "POST", body: { email: "a@b.c", expiresInDays: 7 } });
    await revokeInvite("i1");
    expect(mocks.request).toHaveBeenLastCalledWith("/admin/invites/i1", { method: "DELETE" });
  });

  it("saves settings and sends the test email", async () => {
    await saveAdminSettings({ registration: "closed" });
    expect(mocks.request).toHaveBeenLastCalledWith("/admin/settings", { method: "PATCH", body: { registration: "closed" } });
    mocks.request.mockResolvedValue({ sentTo: "ada@example.com" });
    expect(await sendTestEmail()).toBe("ada@example.com");
  });
});
