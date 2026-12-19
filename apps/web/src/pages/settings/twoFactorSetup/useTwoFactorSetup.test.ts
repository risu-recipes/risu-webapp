import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { useTwoFactorSetup } from "./useTwoFactorSetup";

const mocks = vi.hoisted(() => ({
  startTwoFactor: vi.fn(),
  confirmTwoFactor: vi.fn(),
  refresh: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("../../../api/auth", () => ({ startTwoFactor: mocks.startTwoFactor, confirmTwoFactor: mocks.confirmTwoFactor }));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ refresh: mocks.refresh }) }));
vi.mock("react-router", () => ({ useNavigate: () => mocks.navigate }));

describe("useTwoFactorSetup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("holds the secret and the codes once started", async () => {
    mocks.startTwoFactor.mockResolvedValue({ totpURI: "otpauth://totp/x?secret=ABC", backupCodes: ["a-b"] });
    const { result } = renderHook(() => useTwoFactorSetup());
    await act(() => result.current.start("pw"));
    expect(mocks.startTwoFactor).toHaveBeenCalledWith("pw");
    expect(result.current.setup).toEqual({ totpURI: "otpauth://totp/x?secret=ABC", backupCodes: ["a-b"] });
  });

  it("says a wrong password and stays at the start", async () => {
    mocks.startTwoFactor.mockRejectedValue(new ApiRequestError(400, "INVALID_PASSWORD", "Invalid password"));
    const { result } = renderHook(() => useTwoFactorSetup());
    await act(() => result.current.start("nope"));
    expect(result.current.setup).toBeNull();
    expect(result.current.error).toBe("Wrong password");
  });

  it("turns two-factor on with the code and reads the user again, but stays for the backup codes", async () => {
    mocks.confirmTwoFactor.mockResolvedValue(undefined);
    const { result } = renderHook(() => useTwoFactorSetup());
    expect(result.current.isOn).toBe(false);
    await act(() => result.current.confirm("123456"));
    expect(mocks.confirmTwoFactor).toHaveBeenCalledWith("123456");
    expect(mocks.refresh).toHaveBeenCalled();
    expect(result.current.isOn).toBe(true);
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("leaves for the security page when finished", () => {
    const { result } = renderHook(() => useTwoFactorSetup());
    act(() => result.current.finish());
    expect(mocks.navigate).toHaveBeenCalledWith("/settings/security");
  });

  it("names a wrong code and keeps the page", async () => {
    mocks.confirmTwoFactor.mockRejectedValue(new ApiRequestError(401, "INVALID_CODE", "Invalid code"));
    const { result } = renderHook(() => useTwoFactorSetup());
    await act(() => result.current.confirm("000000"));
    expect(result.current.error).toBe("This code is not right");
    expect(result.current.isOn).toBe(false);
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});
