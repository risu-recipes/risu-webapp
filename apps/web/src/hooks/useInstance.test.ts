import type { PublicInstance } from "@risu/shared/instance";
import { act, renderHook, waitFor } from "@testing-library/react";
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

  it("knows the server's build from the start, so an update shows once a visitor signs in", async () => {
    mocks.getInstance.mockResolvedValue({ ...instance, build: "1" });
    const { useInstance } = await import("./useInstance");
    const { isAppOutdated, noteServerVersion } = await import("../utils/serverVersion");
    const { result } = renderHook(() => useInstance());
    await waitFor(() => expect(result.current.instance).not.toBeNull());
    noteServerVersion("2");
    expect(isAppOutdated()).toBe(true);
  });

  it("reports an error and asks again the next time", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getInstance.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(instance);
    const { useInstance } = await import("./useInstance");
    const failed = renderHook(() => useInstance());
    await waitFor(() => expect(failed.result.current.isError).toBe(true));
    expect(failed.result.current.instance).toBeNull();

    const again = renderHook(() => useInstance());
    await waitFor(() => expect(again.result.current.instance).toEqual(instance));
  });

  it("asks once more for every component on retry, loading meanwhile", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getInstance.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(instance);
    const { useInstance } = await import("./useInstance");
    const { result } = renderHook(() => [useInstance(), useInstance()]);
    await waitFor(() => expect(result.current.map((used) => used.isError)).toEqual([true, true]));
    act(() => result.current[0].retry());
    expect(result.current.map((used) => used.isLoading)).toEqual([true, true]);
    await waitFor(() => expect(result.current.map((used) => used.instance)).toEqual([instance, instance]));
    expect(mocks.getInstance).toHaveBeenCalledTimes(2);
  });
});
