import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useInvite } from "./useInvite";

const mocks = vi.hoisted(() => ({ checkInvite: vi.fn() }));

vi.mock("../api/invites", () => ({ checkInvite: mocks.checkInvite }));

describe("useInvite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("has no invite without a token", () => {
    const { result } = renderHook(() => useInvite(null));
    expect(result.current.check).toBe("none");
    expect(mocks.checkInvite).not.toHaveBeenCalled();
  });

  it("checks a token, then knows the address it is for", async () => {
    mocks.checkInvite.mockResolvedValue({ valid: true, email: "leo@example.com", invitedBy: "Anna" });
    const { result } = renderHook(() => useInvite("tok"));
    expect(result.current.check).toBe("loading");
    await waitFor(() => expect(result.current.check).toBe("valid"));
    expect(result.current.email).toBe("leo@example.com");
    expect(result.current.invitedBy).toBe("Anna");
  });

  it("knows a used or expired invite", async () => {
    mocks.checkInvite.mockResolvedValue({ valid: false, email: null, invitedBy: null });
    const { result } = renderHook(() => useInvite("tok"));
    await waitFor(() => expect(result.current.check).toBe("invalid"));
  });

  it("counts a failed check as invalid", async () => {
    mocks.checkInvite.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useInvite("tok"));
    await waitFor(() => expect(result.current.check).toBe("invalid"));
  });
});
