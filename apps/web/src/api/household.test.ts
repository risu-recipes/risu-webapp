import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptInvite,
  acceptInviteByToken,
  createHousehold,
  createInvite,
  declineInvite,
  getHousehold,
  handOverManager,
  leaveHousehold,
  listInvites,
  listReceivedInvites,
  lookupInvite,
  removeMember,
  revokeInvite,
  searchInvitees,
  updateHousehold,
} from "./household";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("household api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockResolvedValue({ household: { id: "h1" } });
  });

  it("reads the household, which may not exist", async () => {
    expect(await getHousehold()).toEqual({ id: "h1" });
    expect(mocks.request).toHaveBeenCalledWith("/household");
    mocks.request.mockResolvedValue({ household: null });
    expect(await getHousehold()).toBeNull();
  });

  it("creates and updates it", async () => {
    expect(await createHousehold({ name: "Home", timezone: "Europe/Berlin" })).toEqual({ id: "h1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/household", { method: "POST", body: { name: "Home", timezone: "Europe/Berlin" } });
    expect(await updateHousehold({ name: "Flat" })).toEqual({ id: "h1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/household", { method: "PATCH", body: { name: "Flat" } });
  });

  it("leaves, removes a member and hands over the manager role", async () => {
    await leaveHousehold();
    expect(mocks.request).toHaveBeenLastCalledWith("/household/leave", { method: "POST" });
    expect(await removeMember("u/1")).toEqual({ id: "h1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/household/members/u%2F1", { method: "DELETE" });
    expect(await handOverManager("u1")).toEqual({ id: "h1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/household/manager", { method: "POST", body: { userId: "u1" } });
  });

  it("lists and searches for the people to invite", async () => {
    mocks.request.mockResolvedValue({ invites: [{ id: "i1" }], users: [{ id: "u1" }] });
    expect(await listInvites()).toEqual([{ id: "i1" }]);
    expect(mocks.request).toHaveBeenLastCalledWith("/household/invites");
    const signal = new AbortController().signal;
    expect(await searchInvitees("mi", signal)).toEqual([{ id: "u1" }]);
    expect(mocks.request).toHaveBeenLastCalledWith("/household/invitees", { query: { query: "mi" }, signal });
  });

  it("creates and revokes invites", async () => {
    mocks.request.mockResolvedValue({ invite: { id: "i1" } });
    expect(await createInvite({ username: "mia" })).toEqual({ id: "i1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/household/invites", { method: "POST", body: { username: "mia" } });
    await createInvite();
    expect(mocks.request).toHaveBeenLastCalledWith("/household/invites", { method: "POST", body: {} });
    await revokeInvite("i/1");
    expect(mocks.request).toHaveBeenLastCalledWith("/household/invites/i%2F1", { method: "DELETE" });
  });

  it("lists received invites and looks one up by its token", async () => {
    mocks.request.mockResolvedValue({ invites: [{ id: "i1" }], invite: { id: "i2" } });
    expect(await listReceivedInvites()).toEqual([{ id: "i1" }]);
    expect(mocks.request).toHaveBeenLastCalledWith("/household/invites/received");
    expect(await lookupInvite("to/ken")).toEqual({ id: "i2" });
    expect(mocks.request).toHaveBeenLastCalledWith("/household/invites/lookup", { query: { token: "to/ken" } });
  });

  it("accepts with an explicit confirmation, by token or by id, and declines", async () => {
    expect(await acceptInviteByToken("tok")).toEqual({ id: "h1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/household/invites/accept", { method: "POST", body: { token: "tok", confirm: true } });
    expect(await acceptInvite("i/1")).toEqual({ id: "h1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/household/invites/i%2F1/accept", { method: "POST", body: { confirm: true } });
    await declineInvite("i/1");
    expect(mocks.request).toHaveBeenLastCalledWith("/household/invites/i%2F1/decline", { method: "POST" });
  });
});
