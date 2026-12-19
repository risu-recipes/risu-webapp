import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkInvite } from "./invites";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("checkInvite", () => {
  beforeEach(() => vi.clearAllMocks());

  it("asks the server about the token", async () => {
    mocks.request.mockResolvedValue({ valid: true, email: "leo@example.com", invitedBy: "Anna" });
    expect(await checkInvite("a/b")).toEqual({ valid: true, email: "leo@example.com", invitedBy: "Anna" });
    expect(mocks.request).toHaveBeenCalledWith("/invites/a%2Fb");
  });
});
