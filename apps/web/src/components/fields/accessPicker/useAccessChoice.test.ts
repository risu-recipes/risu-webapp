import { defaultAreaAccess } from "@risu/shared/mcpAccess";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { withPreset } from "./accessPreset";
import { useAccessChoice } from "./useAccessChoice";

const mocks = vi.hoisted(() => ({ isAdmin: false }));
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ isAdmin: mocks.isAdmin }) }));

describe("useAccessChoice", () => {
  it("never gives admin scopes for someone who is not an admin", () => {
    mocks.isAdmin = false;
    const { result } = renderHook(() => useAccessChoice({ access: { ...defaultAreaAccess, admin: "write" }, ends: 30 }));
    expect(result.current.scopes.some((scope) => scope.startsWith("admin:"))).toBe(false);
    expect(result.current.isValid).toBe(true);
  });

  it("wants an end for admin scopes, also when \"As before\" means never", () => {
    mocks.isAdmin = true;
    const { result } = renderHook(() => useAccessChoice({ access: { ...defaultAreaAccess, admin: "read" }, ends: "unchanged", currentEnd: null }));
    expect(result.current.adminNeedsEnd).toBe(true);
    expect(result.current.days).toBeUndefined();
    act(() => result.current.setEnds(90));
    expect(result.current.adminNeedsEnd).toBe(false);
    expect(result.current.days).toBe(90);
  });

  it("starts \"Custom\" from what is on, so a read-only connection gets nothing more", () => {
    mocks.isAdmin = false;
    const readOnly = withPreset(defaultAreaAccess, "read");
    const { result } = renderHook(() => useAccessChoice({ access: readOnly, ends: "unchanged", currentEnd: null }));
    expect(result.current.preset).toBe("read");
    act(() => result.current.choosePreset("custom"));
    expect(result.current.preset).toBe("custom");
    expect(result.current.access).toEqual(readOnly);
    act(() => result.current.setAccess({ ...readOnly, household: "off" }));
    // Another preset and back keeps the own choice
    act(() => result.current.choosePreset("write"));
    expect(result.current.preset).toBe("write");
    act(() => result.current.choosePreset("custom"));
    expect(result.current.access).toEqual({ ...readOnly, household: "off" });
  });

  it("is empty with every area off", () => {
    mocks.isAdmin = false;
    const off = Object.fromEntries(Object.keys(defaultAreaAccess).map((area) => [area, "off"])) as typeof defaultAreaAccess;
    const { result } = renderHook(() => useAccessChoice({ access: off, ends: 365 }));
    expect(result.current.isEmpty).toBe(true);
    expect(result.current.isValid).toBe(false);
  });
});
