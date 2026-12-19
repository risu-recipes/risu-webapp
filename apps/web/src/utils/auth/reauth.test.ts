import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { isReauthError, logInAgain } from "./reauth";

const mocks = vi.hoisted(() => ({ signOutOfSession: vi.fn(), assign: vi.fn() }));

vi.mock("../../api/auth", () => ({ signOutOfSession: mocks.signOutOfSession }));

describe("reauth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("location", { assign: mocks.assign });
  });

  it("knows the codes of a change that needs a recent login", () => {
    for (const code of ["reauth_required", "REAUTH_REQUIRED", "SESSION_NOT_FRESH"]) {
      expect(isReauthError(new ApiRequestError(403, code, "Old"))).toBe(true);
    }
    expect(isReauthError(new ApiRequestError(403, "forbidden", "No"))).toBe(false);
    expect(isReauthError(new Error("x"))).toBe(false);
  });

  it("logs out first and then leads to the login that returns to the page", async () => {
    mocks.signOutOfSession.mockResolvedValue(undefined);
    await logInAgain("/settings/security");
    expect(mocks.signOutOfSession).toHaveBeenCalled();
    expect(mocks.assign).toHaveBeenCalledWith("/login?returnTo=%2Fsettings%2Fsecurity");
  });
});
