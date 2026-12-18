import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useUnitSystem } from "./useUnitSystem";

const mocks = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock("../contexts/authContext", () => ({ useAuth: mocks.useAuth }));

describe("useUnitSystem", () => {
  it("follows the unit preference of the signed-in user", () => {
    mocks.useAuth.mockReturnValue({ user: { units: "metric" } });
    expect(renderHook(() => useUnitSystem()).result.current).toBe("metric");
  });

  it("shows amounts as written to visitors", () => {
    mocks.useAuth.mockReturnValue({ user: null });
    expect(renderHook(() => useUnitSystem()).result.current).toBe("original");
  });
});
