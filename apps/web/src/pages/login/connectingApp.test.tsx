import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useConnectingApp } from "./connectingApp";

const mocks = vi.hoisted(() => ({ getConnectRequest: vi.fn() }));
vi.mock("../../api/oauth", () => ({ getConnectRequest: mocks.getConnectRequest, denyConnect: vi.fn() }));

describe("useConnectingApp", () => {
  it("asks again when the request changes, and never shows the app of the old one", async () => {
    mocks.getConnectRequest.mockImplementation(async (id: string) => ({ clientName: id === "req2" ? "Cursor" : "Claude", redirectHost: "x.example" }));
    const { result, rerender } = renderHook(({ id }: { id: string | null }) => useConnectingApp(id), { initialProps: { id: "req1" as string | null } });
    await waitFor(() => expect(result.current?.clientName).toBe("Claude"));
    rerender({ id: "req2" });
    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current?.clientName).toBe("Cursor"));
    rerender({ id: null });
    expect(result.current).toBeNull();
  });
});
