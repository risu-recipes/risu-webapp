import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSignIn } from "./useSignIn";

const mocks = vi.hoisted(() => ({ signInWithProvider: vi.fn() }));

vi.mock("../../api/auth", () => ({ signInWithProvider: mocks.signInWithProvider }));

describe("useSignIn", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("signs in with an OIDC provider, passing the invite token and the page to return to", async () => {
    mocks.signInWithProvider.mockResolvedValue(undefined);
    const { result } = renderHook(() => useSignIn("invite-1", "/recipe/1"));
    await act(() => result.current.signInWithOidc({ id: "authentik", name: "Authentik" }));
    expect(mocks.signInWithProvider).toHaveBeenCalledWith("authentik", "invite-1", "/recipe/1");
    expect(result.current.isLoading).toBe(true);
  });

  it("names the provider when signing in with it fails", async () => {
    mocks.signInWithProvider.mockRejectedValue(new Error("redirect failed"));
    const { result } = renderHook(() => useSignIn());
    await act(() => result.current.signInWithOidc({ id: "authentik", name: "Authentik" }));
    expect(result.current.error).toBe("Failed to sign in with Authentik");
    expect(result.current.isLoading).toBe(false);
  });
});
