import type { PublicInstance } from "@risu/shared/instance";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getInstance: vi.fn() }));

vi.mock("../api/instance", () => ({ getInstance: mocks.getInstance }));

const instance = { instanceName: "Kitchen", needsSetup: false, publicContent: true } as PublicInstance;

describe("useInstance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  it("loads what the instance tells every visitor", async () => {
    mocks.getInstance.mockResolvedValue(instance);
    const { useInstance } = await import("./useInstance");
    const { result } = renderHook(() => useInstance());
    expect(result.current.isLoading).toBe(true);
    expect(result.current.instance).toBeNull();
    await waitFor(() => expect(result.current.instance).toEqual(instance));
    expect(result.current.isError).toBe(false);
  });

  it("makes one request for several components", async () => {
    mocks.getInstance.mockResolvedValue(instance);
    const { useInstance } = await import("./useInstance");
    const first = renderHook(() => useInstance());
    const second = renderHook(() => useInstance());
    await waitFor(() => expect(first.result.current.instance).not.toBeNull());
    await waitFor(() => expect(second.result.current.instance).not.toBeNull());
    expect(mocks.getInstance).toHaveBeenCalledTimes(1);
  });

  it("reports an error and asks again the next time", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getInstance.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(instance);
    const { useInstance } = await import("./useInstance");
    const failed = renderHook(() => useInstance());
    await waitFor(() => expect(failed.result.current.isError).toBe(true));
    expect(failed.result.current.instance).toBeNull();

    const retried = renderHook(() => useInstance());
    await waitFor(() => expect(retried.result.current.instance).toEqual(instance));
  });
});
