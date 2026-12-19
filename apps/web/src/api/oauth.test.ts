import { beforeEach, describe, expect, it, vi } from "vitest";
import { allowConnect, denyConnect, disconnectApp, getConnectRequest, listConnectedApps, updateConnectedApp } from "./oauth";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("oauth api", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads, allows and denies a connection request", async () => {
    await getConnectRequest("r/1");
    expect(mocks.request).toHaveBeenLastCalledWith("/oauth/requests/r%2F1");
    await allowConnect("r1", { scopes: ["recipes:read"], days: 30 });
    expect(mocks.request).toHaveBeenLastCalledWith("/oauth/requests/r1/consent", { method: "POST", body: { scopes: ["recipes:read"], days: 30 } });
    await denyConnect("r1");
    expect(mocks.request).toHaveBeenLastCalledWith("/oauth/requests/r1/deny", { method: "POST", body: {} });
  });

  it("lists, changes and disconnects connected AIs", async () => {
    mocks.request.mockResolvedValueOnce({ apps: [{ id: "g1" }] });
    expect(await listConnectedApps()).toEqual([{ id: "g1" }]);
    expect(mocks.request).toHaveBeenLastCalledWith("/oauth/grants");
    mocks.request.mockResolvedValueOnce({ app: { id: "g1" } });
    expect(await updateConnectedApp("g1", { scopes: ["recipes:read"] })).toEqual({ id: "g1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/oauth/grants/g1", { method: "PATCH", body: { scopes: ["recipes:read"] } });
    await disconnectApp("g1");
    expect(mocks.request).toHaveBeenLastCalledWith("/oauth/grants/g1", { method: "DELETE" });
  });
});
